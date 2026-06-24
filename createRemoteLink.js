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
    fs.createReadStream(filePath)
      .pipe(csv({ headers: ['instanceA', 'instanceB', 'relationship'] }))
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
      },
      timeout: 30000
    }
  );
}

async function remoteLinkExists(instance, issueKey, targetUrl, targetTitle) {
  console.log(`Checking existing links on ${issueKey} for "${targetTitle}"`);
  const response = await axios.get(
    `${instance.domain}/rest/api/3/issue/${issueKey}/remotelink`,
    {
      auth: {
        username: instance.email,
        password: instance.token
      },
      timeout: 30000
    }
  );
  const exists = response.data.some((link) => link.object?.url === targetUrl && link.object?.title === targetTitle);
  console.log(exists ? `EXISTS ${issueKey} -> ${targetTitle}` : `NOT FOUND ${issueKey} -> ${targetTitle}`);
  return exists;
}

async function linkIssues(issueA, issueB, relationship) {
  console.log(`\nProcessing ${issueA} and ${issueB}`);
  const prefix = relationship?.trim() ? `[${relationship.trim()}] ` : '';
  const urlA = `${INSTANCE_B.domain}/browse/${issueB}`;
  const urlB = `${INSTANCE_A.domain}/browse/${issueA}`;
  const titleA = `${prefix}${issueB}`;
  const titleB = `${prefix}${issueA}`;
  try {
    const existsA = await remoteLinkExists(
      INSTANCE_A,
      issueA,
      urlA,
      titleA
    );
    const existsB = await remoteLinkExists(
      INSTANCE_B,
      issueB,
      urlB,
      titleB
    );
    if (existsA) {
      console.log(`SKIP CREATE for ${issueA}`);
    } else {
      console.log(`CREATING LINK on ${issueA}`);
      await createRemoteLink(
        INSTANCE_A,
        issueA,
        urlA,
        titleA
      );
      console.log(`CREATED LINK on ${issueA}`);
    }
    if (existsB) {
      console.log(`SKIP CREATE for ${issueB}`);
    } else {
      console.log(`CREATING LINK on ${issueB}`);
      await createRemoteLink(
        INSTANCE_B,
        issueB,
        urlB,
        titleB
      );
      console.log(`CREATED LINK on ${issueB}`);
    }
    console.log(`SUCCESS ${issueA} and ${issueB}`);
  } catch (err) {
    console.error(`FAILED ${issueA} and ${issueB}`);
    console.error(
      err.response?.data ||
      err.response?.status ||
      err.message
    );
  }
}

async function main() {
  const rows = await readMappings('./mapping.csv');
  console.log(`Found ${rows.length} mappings`);
  let count = 0;
  for (const row of rows) {
    count++;
    console.log(`\n========== ${count}/${rows.length} ==========`);
    await linkIssues(
      row.instanceA?.trim(),
      row.instanceB?.trim(),
      row.relationship
    );
  }
  console.log('\nDONE!');
}

main().catch(console.error);