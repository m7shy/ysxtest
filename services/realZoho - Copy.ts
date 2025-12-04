
import { Email, EmailStatus, AutoFollowUp } from '../types';

// Base URL depends on region, defaulting to .com (US) for now, but logic can handle others
const getApiBase = (region: string = 'US') => {
  switch (region) {
    case 'EU': return 'https://mail.zoho.eu/api';
    case 'IN': return 'https://mail.zoho.in/api';
    case 'AU': return 'https://mail.zoho.com.au/api';
    case 'CN': return 'https://mail.zoho.com.cn/api';
    default: return 'https://mail.zoho.com/api';
  }
};

interface ZohoAccount {
  accountId: string;
  accountName: string;
  isPrimary: boolean;
}

interface ZohoMessage {
  messageId: string;
  toAddress: string;
  subject: string;
  summary: string;
  sentDateInMillis: string | number;
}

// Helper to catch CORS errors specifically
const safeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  try {
    const response = await fetch(input, init);
    return response;
  } catch (error: any) {
    // Catch-all for network errors which is how CORS errors manifest in JS (failed to fetch)
    // We intentionally obscure the technical details to give the user the solution.
    console.error("SafeFetch caught error:", error);
    throw new Error("Connection Blocked (CORS). Browsers block direct API calls from localhost. To test Real API mode, please install a 'Allow CORS' extension or switch back to Simulation Mode.");
  }
};

// Helper to handle API errors
const handleApiError = async (response: Response) => {
  if (!response.ok) {
    let errorDetail = "";
    try {
      // Try to parse JSON error body first
      const errorJson = await response.json();
      if (errorJson && typeof errorJson === 'object') {
         // Zoho often returns { status: { code: ..., description: "..." } }
         if (errorJson.status && errorJson.status.description) {
            errorDetail = errorJson.status.description;
         } else if (errorJson.data && errorJson.data.errorMessage) {
            errorDetail = errorJson.data.errorMessage;
         } else {
            errorDetail = JSON.stringify(errorJson);
         }
      }
    } catch (e) {
      // Fallback to text if JSON parse fails
      errorDetail = await response.text();
    }

    if (response.status === 401) {
      throw new Error("Zoho Access Token Expired or Invalid. Please refresh your token in Settings.");
    }
    
    throw new Error(`Zoho API Error (${response.status}): ${errorDetail || response.statusText}`);
  }
  return response.json();
};

export const getZohoAccountId = async (accessToken: string, region: string): Promise<string> => {
  const baseUrl = getApiBase(region);
  const response = await safeFetch(`${baseUrl}/accounts`, {
    headers: { 'Authorization': `Zoho-oauthtoken ${accessToken}` }
  });
  
  const data = await handleApiError(response);
  
  if (data.data && data.data.length > 0) {
    // Return the primary account or the first one
    const primary = data.data.find((acc: ZohoAccount) => acc.isPrimary) || data.data[0];
    return primary.accountId;
  }
  throw new Error("No Zoho Mail accounts found.");
};

export const fetchRealSentEmails = async (accessToken: string, accountId: string, region: string): Promise<Email[]> => {
  const baseUrl = getApiBase(region);
  
  let folderId = null;

  // 1. Try to get Folder ID for 'Sent'
  try {
    const foldersRes = await safeFetch(`${baseUrl}/accounts/${accountId}/folders`, {
      headers: { 'Authorization': `Zoho-oauthtoken ${accessToken}` }
    });
    const foldersData = await handleApiError(foldersRes);
    
    // @ts-ignore
    const sentFolder = foldersData.data.find((f: any) => 
      f.path.toLowerCase().includes('sent') || f.name.toLowerCase().includes('sent')
    );
    
    if (sentFolder) {
      folderId = sentFolder.folderId;
    }
  } catch (e: any) {
    // If it's an auth error, fail fast instead of falling back
    if (e.message && (e.message.includes('Expired') || e.message.includes('Invalid'))) {
        throw e;
    }
    console.warn("Failed to fetch folders list, attempting search fallback.", e);
  }

  let url = '';
  if (folderId) {
     url = `${baseUrl}/accounts/${accountId}/messages/view?folderId=${folderId}&limit=20&sortorder=desc`;
  } else {
     // Fallback: If we can't find the folder, use the generic search which might include sent items if we filter
     // Note: This is a fallback and might not be perfect in all regions
     url = `${baseUrl}/accounts/${accountId}/messages/search?searchKey=from:me&limit=20`;
  }

  // 2. Fetch Messages
  const response = await safeFetch(url, {
    headers: { 'Authorization': `Zoho-oauthtoken ${accessToken}` }
  });
  
  const data = await handleApiError(response);
  
  if (!data.data) return [];

  // 3. Map to local Email type
  return data.data.map((msg: ZohoMessage) => ({
    id: msg.messageId,
    recipient: msg.toAddress,
    recipientName: msg.toAddress.split('@')[0], // Simple parsing, real API might give display name
    recipientEmail: msg.toAddress,
    company: 'External', // API doesn't give company info easily
    subject: msg.subject,
    body: msg.summary || "Content not downloaded in preview", // summary is a snippet
    sentDate: new Date(Number(msg.sentDateInMillis)).toISOString(),
    status: EmailStatus.NO_REPLY // Default, logic would need to check message threads for replies
  }));
};

export const sendRealEmail = async (
  accessToken: string,
  accountId: string,
  region: string,
  to: string,
  subject: string,
  body: string
): Promise<void> => {
  const baseUrl = getApiBase(region);
  
  const payload = {
    toAddress: to,
    subject: subject,
    content: body,
    askReceipt: "false"
  };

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
