import { useState } from 'react';
import { Download, Play, FileSpreadsheet } from 'lucide-react';
import api, { extractError, downloadProtectedFile } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';

export default function ChairReports() {
  const { showToast } = useToast();
  const [liveReport, setLiveReport] = useState(null);
  const [sampleReport, setSampleReport] = useState(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const previewLive = async () => {
    setLoadingLive(true);
    try {
      const { data } = await api.get('/reports/ranked-csv?format=json');
      setLiveReport(data.data);
      showToast(`Stream pipeline processed ${data.data.review_count} reviews.`, 'success');
    } catch (err) {
      showToast(extractError(err).message, 'error');
    } finally {
      setLoadingLive(false);
    }
  };

  const downloadCsv = async () => {
    setDownloading(true);
    try {
      const filename = await downloadProtectedFile('/reports/ranked-csv', 'ranked_papers.csv');
      showToast(`Downloaded ${filename}`, 'success');
    } catch (err) {
      showToast(extractError(err).message, 'error');
    } finally {
      setDownloading(false);
    }
  };

  const runSample = async () => {
    setLoadingSample(true);
    try {
      const { data } = await api.post('/reports/ranked-csv/from-sample');
      setSampleReport(data.data);
      showToast(`Processed ${data.data.input_file} via Transform stream.`, 'success');
    } catch (err) {
      showToast(extractError(err).message, 'error');
    } finally {
      setLoadingSample(false);
    }
  };

  const renderTable = (report) => (
    <div className="table-wrap" style={{ marginTop: 14 }}>
      <table className="data-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Paper Title</th>
            <th>Track</th>
            <th>Reviews</th>
            <th>Avg Score</th>
            <th>Min / Max</th>
            <th>Decision</th>
          </tr>
        </thead>
        <tbody>
          {report.rankings.map((row) => (
            <tr key={row.paper_id}>
              <td><strong>#{row.rank}</strong></td>
              <td style={{ fontWeight: 600 }}>{row.title}</td>
              <td><span className="badge badge-neutral">{row.track_name}</span></td>
              <td>{row.review_count}</td>
              <td><strong>{Number(row.average_score).toFixed(2)}</strong></td>
              <td style={{ color: 'var(--text-muted)' }}>
                {row.min_score !== '' ? `${row.min_score} / ${row.max_score}` : '—'}
              </td>
              <td><StatusBadge value={row.decision} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Ranked CSV Reports</h1>
          <p className="page-subtitle">
            Node.js <code>Readable → Transform → Writable</code> stream pipeline computing average scores without loading entire review datasets into memory.
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 20 }}>
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div>
              <h3>Live Conference Database Stream</h3>
              <p className="form-hint">Streams reviews from active database (SQLite batches or MongoDB cursor) into ranked CSV.</p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={previewLive} disabled={loadingLive}>
                <Play size={14} /> {loadingLive ? 'Streaming...' : 'Generate Preview'}
              </button>
              <button className="btn btn-primary btn-sm" onClick={downloadCsv} disabled={downloading}>
                <Download size={14} /> {downloading ? 'Preparing...' : 'Download Ranked CSV'}
              </button>
            </div>
          </div>

          {liveReport && (
            <>
              <div className="alert alert-success" style={{ marginBottom: 0 }}>
                <FileSpreadsheet size={16} />
                <span>
                  Generated <strong>{liveReport.filename}</strong> — {liveReport.paper_count} papers ranked from {liveReport.review_count} review records.
                </span>
              </div>
              {renderTable(liveReport)}
            </>
          )}
        </div>

        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div>
              <h3>Sample CSV File Stream Demo</h3>
              <p className="form-hint">
                Streams <code>backend/reports/sample_reviews_input.csv</code> via <code>fs.createReadStream → LineSplitter → CsvParser → ScoreAggregator → WriteStream</code>.
              </p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={runSample} disabled={loadingSample}>
              <Play size={14} /> {loadingSample ? 'Running Pipeline...' : 'Run Sample CSV Stream'}
            </button>
          </div>

          {sampleReport && (
            <>
              <div className="alert alert-info" style={{ marginBottom: 0 }}>
                <FileSpreadsheet size={16} />
                <span>
                  Input: <strong>{sampleReport.input_file}</strong> → Output: <strong>{sampleReport.output_filename}</strong> ({sampleReport.paper_count} papers, {sampleReport.review_count} reviews).
                </span>
              </div>
              {renderTable(sampleReport)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
