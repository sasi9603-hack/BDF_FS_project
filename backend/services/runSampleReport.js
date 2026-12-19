const { generateRankedCsvFromCsvFile } = require('./reportService');

(async () => {
  try {
    const result = await generateRankedCsvFromCsvFile();
    console.log('Stream report generated successfully!');
    console.log(`Input:  ${result.inputFile}`);
    console.log(`Output: ${result.outputPath}`);
    console.log(`Papers: ${result.paperCount}, Reviews processed: ${result.reviewCount}`);
    console.table(result.rankings);
  } catch (err) {
    console.error('Failed to run sample stream report:', err.message);
    process.exit(1);
  }
})();
