import { Email, EmailStatus } from '../types';

// Point to your local proxy server
const getApiBase = (region: string = 'US') => {
  return import.meta.env.VITE_API_URL || 'http://localhost:3001/api/zoho';
};

interface ZohoMessage {
  messageId: string;
  toAddress: string;
  subject: string;
  summary: string;
  sentDateInMillis: string | number;
}

const safeDateConvert = (dateInput: string | number): string => {
  try {
    const num = Number(dateInput);
    if (!isNaN(num) && num > 0) return new Date(num).toISOString();
    return new Date().toISOString();
  } catch (e) {
    return new Date().toISOString();
  }
};

const extractEmail = (raw: string): string => {
  if (!raw) return 'unknown@example.com';
  // Remove brackets and quotes
  let clean = raw.replace(/[<>"']/g, '').trim();
  
  // If string has spaces (e.g. "Name email@domain.com"), grab the last part
  const parts = clean.split(' ');
  if (parts.length > 1) {
    const lastPart = parts[parts.length - 1];
    if (lastPart.includes('@')) clean = lastPart;
  }
  return clean;
};

const safeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  try {
    const headers = new Headers(init?.headers || {});
    headers.append('x-zoho-region', 'US'); 

    const response = await fetch(input, { ...init, headers });
    return response;
  } catch (error: any) {
    console.error("Proxy Connection Error:", error);
    throw new Error("Could not connect to Backend Proxy. Ensure 'node index.js' is running.");
  }
};

const handleApiError = async (response: Response) => {
  if (!response.ok) {
    let errorDetail = "";
    try {
      const errorJson = await response.json();
      if (errorJson?.data) {
         errorDetail = JSON.stringify(errorJson.data);
      } else if (errorJson?.status?.description) {
         errorDetail = errorJson.status.description;
      } else {
         errorDetail = JSON.stringify(errorJson);
      }
    } catch (e) {
      errorDetail = await response.text();
    }

    if (response.status === 401) {
      throw new Error("Zoho Access Token Expired. Refresh token in Settings.");
    }
    
    throw new Error(`Zoho API Error ${response.status}: ${errorDetail}`);
  }
  return response.json();
};

export const getZohoAccountId = async (accessToken: string, region: string): Promise<string> => {
  const baseUrl = getApiBase(region);
  const response = await safeFetch(`${baseUrl}/accounts`, {
    headers: { 'Authorization': `Zoho-oauthtoken ${accessToken}` }
  });
  const data = await handleApiError(response);
  
  const accounts = Array.isArray(data.data) ? data.data : [data.data];
  const primary = accounts.find((acc: any) => acc.isPrimary) || accounts[0];
  return primary.accountId;
};

// NEW: Helper to get the sender email address
const getFromAddress = async (accessToken: string, accountId: string, baseUrl: string): Promise<string> => {
  try {
    const response = await safeFetch(`${baseUrl}/accounts`, {
        headers: { 'Authorization': `Zoho-oauthtoken ${accessToken}` }
    });
    const data = await response.json();
    const accounts = Array.isArray(data.data) ? data.data : [data.data];
    const account = accounts.find((acc: any) => acc.accountId === accountId);
    // incomingUserName is usually the email address in Zoho API
    return account?.incomingUserName || account?.emailAddress || "";
  } catch (e) {
    console.warn("Failed to fetch From Address", e);
    return "";
  }
};

export const fetchRealSentEmails = async (accessToken: string, accountId: string, region: string): Promise<Email[]> => {
  const baseUrl = getApiBase(region);
  const response = await safeFetch(`${baseUrl}/accounts/${accountId}/messages/search?searchKey=from:me&limit=20`, {
    headers: { 'Authorization': `Zoho-oauthtoken ${accessToken}` }
  });
  
  const data = await handleApiError(response);
  if (!data.data) return [];

  return data.data.map((msg: ZohoMessage) => ({
    id: msg.messageId,
    recipient: extractEmail(msg.toAddress),
    recipientName: (msg.toAddress || 'Unknown').split('<')[0].trim(), 
    company: 'External', 
    subject: msg.subject || '(No Subject)',
    body: msg.summary || "Content not available",
    sentDate: safeDateConvert(msg.sentDateInMillis),
    status: EmailStatus.NO_REPLY
  }));
};

export const sendRealEmail = async (
  accessToken: string,
  accountId: string,
  region: string,
  to: string,
  subject: string,
  body: string,
  parentMessageId?: string 
): Promise<void> => {
  const baseUrl = getApiBase(region);
  
  // 1. Fetch the sender address (Required by Zoho)
  const fromAddr = await getFromAddress(accessToken, accountId, baseUrl);
  
  const payload: any = {
    fromAddress: fromAddr, // <--- ADDED THIS FIELD
    toAddress: extractEmail(to),
    subject: subject || "(No Subject)",
    content: body || " "
  };

  if (parentMessageId) {
    payload.action = "reply";
    payload.originalMessageId = parentMessageId;
  }

  console.log("🚀 Sending Payload:", JSON.stringify(payload, null, 2));

  const response = await safeFetch(`${baseUrl}/accounts/${accountId}/messages`, {
    method: 'POST',
    headers: {
      'Authorization': `Zoho-oauthtoken ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  await handleApiError(response);
};