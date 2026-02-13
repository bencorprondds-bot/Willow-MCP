#!/usr/bin/env node

import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { google } from 'googleapis';
import { createClient } from '@supabase/supabase-js';
import Anthropic from '@anthropic-ai/sdk';

const rl = readline.createInterface({ input, output });

async function ask(question, defaultValue = '') {
  const answer = await rl.question(`${question}${defaultValue ? ` [${defaultValue}]` : ''}: `);
  return answer.trim() || defaultValue;
}

async function main() {
  console.log('\n🌿 Willow MCP Setup\n==================\n');
  console.log('This script will help you configure your environment variables and set up Google Drive folders.\n');

  // Load existing .env if present
  let existingEnv = {};
  try {
    const envContent = await fs.readFile('.env', 'utf-8');
    envContent.split('\n').forEach(line => {
      const [key, value] = line.split('=');
      if (key && value) existingEnv[key.trim()] = value.trim();
    });
    console.log('Found existing .env file. Using values as defaults.\n');
  } catch (err) {
    // No .env file
  }

  // 1. Supabase Configuration
  console.log('--- 1. Supabase Configuration ---');
  const supabaseUrl = await ask('Supabase Project URL', existingEnv.SUPABASE_URL);
  const supabaseKey = await ask('Supabase Service Role Key', existingEnv.SUPABASE_KEY);

  let supabase;
  if (supabaseUrl && supabaseKey) {
    try {
      supabase = createClient(supabaseUrl, supabaseKey);
      // Simple check (might fail if tables don't exist, but that's okay)
      console.log('✅ Supabase client initialized.');
    } catch (err) {
      console.error('❌ Failed to initialize Supabase client:', err.message);
    }
  }

  console.log('\n⚠️  IMPORTANT: Please ensure you have run the SQL migrations in the `migrations/` folder in your Supabase SQL Editor.');
  console.log('   This creates the necessary tables for memory and personas.\n');

  // 2. Anthropic Configuration
  console.log('--- 2. Anthropic Configuration ---');
  const anthropicKey = await ask('Anthropic API Key', existingEnv.ANTHROPIC_API_KEY);

  if (anthropicKey) {
    try {
      const anthropic = new Anthropic({ apiKey: anthropicKey });
      await anthropic.messages.create({
        model: 'claude-3-haiku-20240307',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'Hi' }],
      });
      console.log('✅ Anthropic API key verified.');
    } catch (err) {
      console.warn('⚠️  Could not verify Anthropic API key:', err.message);
    }
  }

  // 3. Google Drive Configuration
  console.log('\n--- 3. Google Drive Configuration ---');
  const credentialsPath = await ask('Path to Google Service Account JSON', existingEnv.GOOGLE_CREDENTIALS_PATH);

  let driveRootId = existingEnv.DRIVE_ROOT_FOLDER_ID;
  let folderIds = {};

  if (credentialsPath) {
    try {
      const auth = new google.auth.GoogleAuth({
        keyFile: credentialsPath,
        scopes: ['https://www.googleapis.com/auth/drive'],
      });
      const drive = google.drive({ version: 'v3', auth });

      console.log('✅ Authenticated with Google Drive.');

      const rootName = await ask('Name for Root Folder', 'Willow Creative Partner');

      // Search for root folder
      console.log(`Searching for folder "${rootName}"...`);
      const res = await drive.files.list({
        q: `mimeType = 'application/vnd.google-apps.folder' and name = '${rootName}' and trashed = false`,
        fields: 'files(id, name)',
      });

      if (res.data.files && res.data.files.length > 0) {
        driveRootId = res.data.files[0].id;
        console.log(`✅ Found existing root folder: ${rootName} (${driveRootId})`);
      } else {
        console.log(`Creating new root folder: ${rootName}...`);
        const folder = await drive.files.create({
          requestBody: {
            name: rootName,
            mimeType: 'application/vnd.google-apps.folder',
          },
          fields: 'id',
        });
        driveRootId = folder.data.id;
        console.log(`✅ Created root folder: ${driveRootId}`);
      }

      // Create subfolders
      const subfolders = [
        'inbox',
        'in_development',
        'ready_for_review',
        'published',
        'characters',
        'reference_docs',
        'world',
      ];

      console.log('Ensuring standard subfolders exist...');

      for (const sub of subfolders) {
        // Search inside root
        const subRes = await drive.files.list({
          q: `mimeType = 'application/vnd.google-apps.folder' and name = '${sub}' and '${driveRootId}' in parents and trashed = false`,
          fields: 'files(id)',
        });

        if (subRes.data.files && subRes.data.files.length > 0) {
          folderIds[sub] = subRes.data.files[0].id;
          console.log(`  - Found existing: ${sub}`);
        } else {
          const newFolder = await drive.files.create({
            requestBody: {
              name: sub,
              mimeType: 'application/vnd.google-apps.folder',
              parents: [driveRootId],
            },
            fields: 'id',
          });
          folderIds[sub] = newFolder.data.id;
          console.log(`  - Created: ${sub}`);
        }
      }

    } catch (err) {
      console.error('❌ Google Drive setup failed:', err.message);
    }
  }

  // 4. Generate .env
  console.log('\n--- 4. Saving Configuration ---');

  const envContent = [
    `SUPABASE_URL=${supabaseUrl}`,
    `SUPABASE_KEY=${supabaseKey}`,
    `ANTHROPIC_API_KEY=${anthropicKey}`,
    `GOOGLE_CREDENTIALS_PATH=${credentialsPath}`,
    `DRIVE_ROOT_FOLDER_ID=${driveRootId || ''}`,
    '',
    '# Legacy Folder IDs (for backward compatibility)',
    ...Object.entries(folderIds).map(([k, v]) => `DRIVE_FOLDER_${k.toUpperCase()}=${v}`),
  ].join('\n');

  try {
    await fs.writeFile('.env', envContent);
    console.log('✅ Configuration saved to .env');
  } catch (err) {
    console.error('❌ Failed to write .env:', err.message);
  }

  console.log('\n🎉 Setup Complete!');
  console.log('You can now restart the MCP server.');

  rl.close();
}

main().catch(console.error);
