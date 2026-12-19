const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const config = require('../config/env');
const { AppError } = require('./response');
const { safeDeleteFile, fileExists } = require('./fileService');

const csvEscape = (value) => {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Splits a UTF-8 byte stream into individual non-empty lines without buffering the whole file.
 */
class LineSplitterTransform extends Transform {
  constructor() {
    super({ readableObjectMode: true });
    this.remainder = '';
  }

  _transform(chunk, _encoding, callback) {
    this.remainder += chunk.toString('utf8');
    const lines = this.remainder.split(/\r?\n/);
    this.remainder = lines.pop() || '';
    for (const line of lines) {
      if (line.trim().length > 0) this.push(line);
    }
    callback();
  }

  _flush(callback) {
    if (this.remainder.trim().length > 0) {
      this.push(this.remainder);
    }
    callback();
  }
}

/**
 * Parses CSV lines (supporting quoted fields) into review row objects.
 */
class CsvLineParserTransform extends Transform {
  constructor() {
    super({ objectMode: true });
    this.headers = null;
    this.lineNumber = 0;
  }

  _parseLine(line) {
    const fields = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        fields.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    fields.push(current.trim());
    return fields;
  }

  _transform(line, _encoding, callback) {
    this.lineNumber += 1;
    const values = this._parseLine(line);
    if (!this.headers) {
      this.headers = values.map((h) => h.trim());
      return callback();
    }

    if (values.length !== this.headers.length) {
      return callback(
        new Error(`Malformed CSV at line ${this.lineNumber}: expected ${this.headers.length} columns, got ${values.length}`)
      );
    }

    const row = {};
    this.headers.forEach((h, idx) => {
      row[h] = values[idx];
    });
    this.push(row);
    return callback();
  }
}

/**
 * Transform stream that incrementally aggregates review scores per paper
 * using O(unique_papers) compact accumulator state instead of storing all raw reviews.
 */
class ScoreAggregatorTransform extends Transform {
  constructor() {
    super({ objectMode: true });
    this.statsByPaper = new Map();
    this.totalReviewsProcessed = 0;
  }

  _transform(row, _encoding, callback) {
    try {
      const paperId = row.paper_id;
      if (!paperId) return callback();

      const key = String(paperId);
      if (!this.statsByPaper.has(key)) {
        this.statsByPaper.set(key, {
          paper_id: key,
          title: row.title || '',
          track_name: row.track_name || 'Unassigned',
          decision: row.decision || row.status || 'pending',
          review_count: 0,
          score_sum: 0,
          min_score: null,
          max_score: null,
          recommendations: [],
        });
      }

      const entry = this.statsByPaper.get(key);
      if (row.score !== null && row.score !== undefined && row.score !== '') {
        const numericScore = Number(row.score);
        if (!Number.isFinite(numericScore) || numericScore < 1 || numericScore > 10) {
          return callback(new Error(`Invalid review score "${row.score}" for paper ${key}`));
        }
        entry.review_count += 1;
        entry.score_sum += numericScore;
        entry.min_score = entry.min_score === null ? numericScore : Math.min(entry.min_score, numericScore);
        entry.max_score = entry.max_score === null ? numericScore : Math.max(entry.max_score, numericScore);
        if (row.recommendation) entry.recommendations.push(row.recommendation);
        this.totalReviewsProcessed += 1;
      }

      return callback();
    } catch (err) {
      return callback(err);
    }
  }

  _flush(callback) {
    try {
      const ranked = Array.from(this.statsByPaper.values())
        .map((entry) => {
          const avgScore =
            entry.review_count > 0 ? Number((entry.score_sum / entry.review_count).toFixed(2)) : 0;
          return {
            paper_id: entry.paper_id,
            title: entry.title,
            track_name: entry.track_name,
            review_count: entry.review_count,
            average_score: avgScore,
            min_score: entry.min_score ?? '',
            max_score: entry.max_score ?? '',
            decision: entry.decision,
          };
        })
        .sort((a, b) => {
          if (b.average_score !== a.average_score) return b.average_score - a.average_score;
          if (b.review_count !== a.review_count) return b.review_count - a.review_count;
          return String(a.title).localeCompare(String(b.title));
        })
        .map((row, index) => ({
          rank: index + 1,
          ...row,
        }));

      this.push({
        isHeader: true,
        line: 'rank,paper_id,title,track_name,review_count,average_score,min_score,max_score,decision\n',
      });

      for (const row of ranked) {
        const line = [
          row.rank,
          csvEscape(row.paper_id),
          csvEscape(row.title),
          csvEscape(row.track_name),
          row.review_count,
          row.average_score.toFixed(2),
          row.min_score,
          row.max_score,
          csvEscape(row.decision),
        ].join(',');
        this.push({ isHeader: false, row, line: `${line}\n` });
      }

      callback();
    } catch (err) {
      callback(err);
    }
  }
}

/**
 * Generates a ranked CSV file from an object-mode Readable stream of review rows.
 */
const generateRankedCsvFromStream = async (sourceReadable, outputPrefix = 'ranked_papers') => {
  await fsp.mkdir(config.reportDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${outputPrefix}_${timestamp}.csv`;
  const outputPath = path.join(config.reportDir, filename);

  const aggregator = new ScoreAggregatorTransform();
  const rows = [];

  const toCsvStringTransform = new Transform({
    objectMode: true,
    transform(item, _encoding, callback) {
      if (!item.isHeader && item.row) {
        rows.push(item.row);
      }
      callback(null, item.line);
    },
  });

  const writable = fs.createWriteStream(outputPath, { encoding: 'utf8' });

  try {
    await pipeline(sourceReadable, aggregator, toCsvStringTransform, writable);
    return {
      filename,
      outputPath,
      paperCount: rows.length,
      reviewCount: aggregator.totalReviewsProcessed,
      rankings: rows,
    };
  } catch (err) {
    await safeDeleteFile(outputPath);
    throw new AppError(500, `CSV stream report generation failed: ${err.message}`);
  }
};

/**
 * Streams a sample/input CSV file from disk through LineSplitter -> CsvParser -> Aggregator -> CSV output.
 */
const generateRankedCsvFromCsvFile = async (inputCsvPath = null) => {
  const targetInput = inputCsvPath || path.join(config.reportDir, 'sample_reviews_input.csv');
  const exists = await fileExists(targetInput);
  if (!exists) {
    throw new AppError(404, `Input CSV file not found: ${path.basename(targetInput)}`);
  }

  await fsp.mkdir(config.reportDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `ranked_papers_sample_${timestamp}.csv`;
  const outputPath = path.join(config.reportDir, filename);

  const source = fs.createReadStream(targetInput, { encoding: 'utf8' });
  const splitter = new LineSplitterTransform();
  const parser = new CsvLineParserTransform();
  const aggregator = new ScoreAggregatorTransform();
  const rows = [];

  const toCsvStringTransform = new Transform({
    objectMode: true,
    transform(item, _encoding, callback) {
      if (!item.isHeader && item.row) {
        rows.push(item.row);
      }
      callback(null, item.line);
    },
  });

  const writable = fs.createWriteStream(outputPath, { encoding: 'utf8' });

  try {
    await pipeline(source, splitter, parser, aggregator, toCsvStringTransform, writable);
    return {
      inputFile: path.basename(targetInput),
      filename,
      outputPath,
      paperCount: rows.length,
      reviewCount: aggregator.totalReviewsProcessed,
      rankings: rows,
    };
  } catch (err) {
    await safeDeleteFile(outputPath);
    throw new AppError(500, `Sample CSV stream pipeline failed: ${err.message}`);
  }
};

/**
 * Creates an object-mode Readable stream over SQLite rows without loading the full table into memory.
 */
const createSqliteReviewStream = (db, sql, params = []) =>
  Readable.from(
    (async function* generateRows() {
      const batchSize = 50;
      let offset = 0;
      while (true) {
        const pagedSql = `${sql} LIMIT ? OFFSET ?`;
        const rows = await new Promise((resolve, reject) => {
          db.all(pagedSql, [...params, batchSize, offset], (err, result) => {
            if (err) return reject(err);
            resolve(result);
          });
        });
        if (!rows || rows.length === 0) break;
        for (const row of rows) {
          yield row;
        }
        if (rows.length < batchSize) break;
        offset += rows.length;
      }
    })()
  );

module.exports = {
  ScoreAggregatorTransform,
  LineSplitterTransform,
  CsvLineParserTransform,
  generateRankedCsvFromStream,
  generateRankedCsvFromCsvFile,
  createSqliteReviewStream,
};
