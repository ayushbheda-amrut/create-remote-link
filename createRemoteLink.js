import fs from 'fs';
import csv from 'csv-parser';
import axios from 'axios';

import 'dotenv/config';

const INSTANCE_A = {
  domain: process.env.INSTANCE_A_DOMAIN,
  email: process.env.INSTANCE_A_EMAIL,
  token: process.env.INSTANCE_A_PASSWORD
};

const INSTANCE_B = {
  domain: process.env.INSTANCE_B_DOMAIN,
  email: process.env.INSTANCE_B_EMAIL,
  token: process.env.INSTANCE_B_PASSWORD
};

function readMappings(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(filePath).pipe(csv({headers: ['instanceA', 'instanceB']}))
      .on('data', (row) => rows.push(row))
      .on('end', () => {
        rows.shift(); 
        resolve(rows);
      })
      .on('error', reject);
  });
}

async function createRemoteLink(instance, issueKey, targetUrl, targetTitle) {
  return axios.post(
    `${instance.domain}/rest/api/3/issue/${issueKey}/remotelink`,
    {
      object: {
        url: targetUrl,
        title: targetTitle
      }
    },
    {
      auth: {
        username: instance.email,
        password: instance.token
      }
    }
  );
}

async function linkIssues(issueA, issueB) {
  console.log(`Processing ${issueA} and ${issueB}`);
  try {
    await Promise.all([
      createRemoteLink(
        INSTANCE_A,
        issueA,
        `${INSTANCE_B.domain}/browse/${issueB}`,
        issueB
      ),
      createRemoteLink(
        INSTANCE_B,
        issueB,
        `${INSTANCE_A.domain}/browse/${issueA}`,
        issueA
      )
    ]);
    console.log(`SUCCESS ${issueA} and ${issueB}`);
  } catch (err) {
    console.error(`FAILED ${issueA} and ${issueB}`);
    console.error(err.response?.data || err.message);
  }
}

async function main() {
  const rows = await readMappings('./mapping.csv');
  console.log(`Found ${rows.length} mappings`);
  await Promise.allSettled(
    rows.map((row) =>
      linkIssues(row.instanceA?.trim(), row.instanceB?.trim())
  )
);
  console.log('DONE!');
}

main().catch(console.error);