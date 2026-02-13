import { google } from 'googleapis';

let driveClient = null;
let docsClient = null;

export async function getGoogleClients() {
  if (driveClient && docsClient) {
    return { drive: driveClient, docs: docsClient };
  }

  const credentialsPath = process.env.GOOGLE_CREDENTIALS_PATH;
  if (!credentialsPath) {
    throw new Error('GOOGLE_CREDENTIALS_PATH environment variable not set');
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: credentialsPath,
    scopes: [
      'https://www.googleapis.com/auth/drive',
      'https://www.googleapis.com/auth/documents',
    ],
  });

  driveClient = google.drive({ version: 'v3', auth });
  docsClient = google.docs({ version: 'v1', auth });

  return { drive: driveClient, docs: docsClient };
}
