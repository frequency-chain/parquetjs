/* eslint mocha/no-setup-in-describe: 'off' */
import { expect } from 'chai';
import path from 'node:path';
import fs from 'node:fs';

import parquet from '../../parquet';
import { getStats } from './stats';

// Used for testing a single file. Example:
// const onlyTest = 'single_nan.parquet';
const onlyTest = null;

// Test files currently unsupported / needing separate test
// eslint-disable-next-line mocha/no-exports
export const unsupported = [];

// For JSON printing of failures with BitInts
BigInt.prototype.toJSON = function () {
  return String(this);
};

describe.only('Stats Test for all files', function () {
  const listOfFiles = fs
    .readdirSync(path.join(__dirname, 'files'))
    .filter((x) => x.endsWith('.parquet') && !unsupported.includes(x));

  for (const filename of listOfFiles) {
    if (onlyTest && onlyTest !== filename) continue;
    it(`Reading stats for ${filename}`, async function () {
      const reader = await parquet.ParquetReader.openFile(path.join(__dirname, 'files', filename));
      const schema = reader.getSchema();
      expect(schema.fieldList).to.have.length.greaterThan(0);
      const rowGroupStats = reader.getStatistics();
      // Get the example if needed
      // console.log({ [filename]: JSON.stringify(rowGroupStats) });

      // validate that the first record has the expected values
      const [shouldTest, expectedStats] = getStats(filename);
      if (shouldTest) {
        for (const field in rowGroupStats[0]) {
          expect(expectedStats[0][field]).to.deep.equal(rowGroupStats[0][field], `${filename} - "${field}" mismatch. Expected: "${JSON.stringify(expectedStats[0][field])}" Got: "${JSON.stringify(rowGroupStats[0][field])}"`);
        }
        expect(rowGroupStats).to.deep.equal(expectedStats);
      }
    });

  }
});
