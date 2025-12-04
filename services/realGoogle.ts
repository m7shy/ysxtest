import { Email, EmailStatus } from '../types';

// Helper to catch CORS errors specifically
const safeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  try {
    const response = await fetch(input, init);
    return response;
  } catch (error: any) {
    console.error("Google SafeFetch caught error:", error);
    throw new Error("Connection Blocked (CORS). Browsers block direct API calls from localhost. To test Real API mode, please install a 'Allow CORS' extension or switch back to Simulation Mode.");
  }
};

const handleApiError = async (response: Response) => {
  if (!response.ok) {
    let errorDetail = "";
    try {
      const errorJson = await response.json();
      errorDetail = errorJson.error?.message || JSON.stringify(errorJson);
    } catch (e) {
      errorDetail = await response.text();
    }

    if (response.status === 401) {
      throw new Error("Google Access Token Expired or Invalid. Please refresh your token in Settings.");
    }
    
    throw new Error(`Google API Error (${response.status}): ${errorDetail || response.statusText}`);
  }
  return response.json();
};

export const fetchGoogleEmails = async (accessToken: string): Promise<Email[]> => {
  // 1. List messages from 'me' with 'label:SENT'
  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=label:SENT&maxResults=20`;
  const listResponse = await safeFetch(listUrl, {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });
  
  const listData = await handleApiError(listResponse);
  if (!listData.messages || listData.messages.length === 0) return [];

  // 2. Batch get details (in parallel for simplicity, though batch endpoint exists)
  const emails: Email[] = [];
  
  // Limit to 20 to avoid rate limits in this client-side demo
  const messagesToFetch = listData.messages.slice(0, 20);

  await Promise.all(messagesToFetch.map(async (msg: any) => {
    try {
      const detailResponse = await safeFetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      const detail = await handleApiError(detailResponse);
      
      const headers = detail.payload.headers;
      const subject = headers.find((h: any) => h.name === 'Subject')?.value || '(No Subject)';
      const to = headers.find((h: any) => h.name === 'To')?.value || '';
      const date = headers.find((h: any) => h.name === 'Date')?.value;
      const snippet = detail.snippet;

      // Simple recipient name parsing
      let recipientName = to.split('<')[0].trim().replace(/"/g, '');
      let recipientEmail = to;
      if (to.includes('<')) {
        recipientEmail = to.match(/<([^>]+)>/)[1];
      }
      if (!recipientName) recipientName = recipientEmail.split('@')[0];

      emails.push({
        id: detail.id,
        recipient: recipientEmail,
        recipientName: recipientName,
        company: 'External',
        subject: subject,
        body: snippet, // Using snippet for preview. Full body needs multipart parsing.
        sentDate: new Date(date).toISOString(),
        status: EmailStatus.NO_REPLY,
        provider: 'GMAIL'
      });
    } catch (e) {
      console.warn("Failed to fetch message details", msg.id, e);
    }
  }));

  return emails;
};

export const sendGoogleEmail = async (accessToken: string, to: string, subject: string, body: string) => {
  // Construct raw email (RFC 2822)
  // Simple plain text construction
  const emailContent = [
    `To: ${to}`,
    `Subject: ${subject}`,
    `Content-Type: text/plain; charset=utf-8`,
    ``,
    body
  ].join('\n');

  // Base64Url encode
  const base64EncodedEmail = btoa(emailContent).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const response = await safeFetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/send`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      raw: base64EncodedEmail
    })
  });

  await handleApiError(response);
};