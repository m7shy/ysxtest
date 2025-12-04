import React, { useState, useEffect, useRef } from 'react';
import { fetchSentEmails, sendFollowUpEmail, sendNewEmail } from './services/mockZoho';
import { getZohoAccountId, fetchRealSentEmails, sendRealEmail } from './services/realZoho';
import { fetchGoogleEmails, sendGoogleEmail } from './services/realGoogle';
import { Email, EmailStatus, AutoFollowUp, UserSettings, FollowUpTone, Lead, Campaign, Recipient } from './types';
import EmailCard from './components/EmailCard';
import ComposeFollowUp from './components/ComposeFollowUp';
import ComposeNewEmail from './components/ComposeNewEmail';
import LoginScreen from './components/LoginScreen';
import SettingsModal from './components/SettingsModal';
import { TemplatesView } from './components/TemplatesView';
import { AnalyticsView } from './components/AnalyticsView';
import { IntegrationsView } from './components/IntegrationsView';
import { DocumentationView } from './components/DocumentationView';
import { LeadsView } from './components/LeadsView';
import { BrandOSView } from './components/BrandOSView';
import { PerformanceView } from './components/PerformanceView';
import { StoryVaultView } from './components/StoryVaultView';
import { CampaignsListView } from './components/CampaignsListView';
import { Mail, Search, RefreshCcw, Layout, AlertCircle, CheckCircle2, CalendarClock, Plus, Moon, Sun, FileText, BarChart3, Settings, Layers, X, Users, Filter, Calendar, User, Menu, PlugZap, Palette, TrendingUp, Film, ChevronLeft, Check, RotateCcw, Megaphone } from 'lucide-react';

type View = 'DASHBOARD' | 'TEMPLATES' | 'ANALYTICS' | 'INTEGRATIONS' | 'DOCUMENTATION' | 'LEADS' | 'BRAND_OS' | 'PERFORMANCE' | 'STORY_VAULT' | 'CAMPAIGNS';

const DEFAULT_SETTINGS: UserSettings = {
  zohoClientId: '',
  zohoClientSecret: '',
  zohoRegion: 'US',
  defaultTone: FollowUpTone.PROFESSIONAL,
  emailSignature: 'John Doe',
  syncLookbackDays: 30,
  autoSync: true,
  useRealApi: false,
  activeProvider: 'ZOHO',
  zohoAccessToken: '',
  googleClientId: '',
  googleAccessToken: '',
  googleRefreshToken: ''
};

// Mock Initial Campaigns
const INITIAL_CAMPAIGNS: Campaign[] = [
  {
    id: 'c1',
    name: 'Q4 Sales Outreach',
    status: 'ACTIVE',
    recipients: [{ email: 'ceo@tech.com', name: 'John Tech', company: 'Tech Inc' }, { email: 'cto@tech.com', name: 'Jane Tech', company: 'Tech Inc' }],
    subject: 'Partnership Opportunity',
    body: 'Hi, wanted to reach out...',
    scheduledAt: new Date(Date.now() + 86400000).toISOString(),
    createdAt: new Date().toISOString(),
    distributionMethod: 'INDIVIDUAL',
    autoFollowUps: [],
    progress: 45,
    stats: { sent: 12, clicked: 3, replied: 1, opportunities: 0 }
  },
  {
    id: 'c2',
    name: 'Webinar Invites - March',
    status: 'PAUSED',
    recipients: [],
    subject: 'Join our exclusive webinar',
    body: '...',
    scheduledAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    distributionMethod: 'INDIVIDUAL',
    autoFollowUps: [],
    progress: 12,
    stats: { sent: 50, clicked: 8, replied: 0, opportunities: 0 }
  }
];

const App: React.FC = () => {
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'NO_REPLY' | 'SCHEDULED' | 'REPLIED'>('NO_REPLY');
  const [zohoConnected, setZohoConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [darkMode, setDarkMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Notification State
  const [notification, setNotification] = useState<{type: 'SUCCESS' | 'ERROR', message: string} | null>(null);
  
  // Advanced Filtering State
  const [showFilters, setShowFilters] = useState(false);
  const [senderFilter, setSenderFilter] = useState('');
  const [dateRange, setDateRange] = useState<{start: string, end: string}>({ start: '', end: '' });
  
  // Campaign State
  const [campaigns, setCampaigns] = useState<Campaign[]>(INITIAL_CAMPAIGNS);

  // View State
  const [currentView, setCurrentView] = useState<View>('DASHBOARD');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // New Email State
  const [isComposing, setIsComposing] = useState(false);
  const [composeInitialData, setComposeInitialData] = useState<{email: string, name: string, company: string} | undefined>(undefined);

  // Settings State - Load from LocalStorage
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [userSettings, setUserSettings] = useState<UserSettings>(() => {
    const saved = localStorage.getItem('ysxflow_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Merge with defaults to ensure new fields (like zohoAccountId) are present
        return { ...DEFAULT_SETTINGS, ...parsed };
      } catch (e) {
        console.error("Failed to parse saved settings", e);
      }
    }
    return DEFAULT_SETTINGS;
  });

  // Handle OAuth Callback (Implicit Flow)
  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.includes('access_token')) {
      try {
        // Remove the '#'
        const params = new URLSearchParams(hash.substring(1));
        const accessToken = params.get('access_token');
        const state = params.get('state'); // 'provider=zoho' or 'provider=google'

        if (accessToken) {
          let newSettings = { ...userSettings, useRealApi: true };
          
          if (state && state.includes('provider=google')) {
             newSettings.googleAccessToken = accessToken;
             newSettings.activeProvider = 'GMAIL';
             setNotification({ type: 'SUCCESS', message: 'Google Workspace Connected Successfully!' });
          } else {
             // Default to Zoho if state is missing or matches zoho
             newSettings.zohoAccessToken = accessToken;
             newSettings.activeProvider = 'ZOHO';
             setNotification({ type: 'SUCCESS', message: 'Zoho Mail Connected Successfully!' });
          }
          
          setUserSettings(newSettings);
          localStorage.setItem('ysxflow_settings', JSON.stringify(newSettings));
          
          // Clear hash to clean URL
          window.history.replaceState(null, '', window.location.pathname);
          
          setZohoConnected(true);
        }
      } catch (e) {
        console.error("Error parsing OAuth hash", e);
        setNotification({ type: 'ERROR', message: 'Failed to complete OAuth connection.' });
      }
    }
  }, []);

  // Persist Settings to LocalStorage
  useEffect(() => {
    localStorage.setItem('ysxflow_settings', JSON.stringify(userSettings));
  }, [userSettings]);

  // Auto-dismiss notification
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  const showToast = (type: 'SUCCESS' | 'ERROR', message: string) => {
    setNotification({ type, message });
  };

  // Refs for Keyboard Shortcuts
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedEmail = emails.find(e => e.id === selectedEmailId);
  
  const filteredEmails = emails.filter(e => {
    let matches = true;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      matches = (
        e.recipientName.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q) ||
        (e.company && e.company.toLowerCase().includes(q)) ||
        e.recipient.toLowerCase().includes(q)
      );
    } else {
      if (filter === 'NO_REPLY') {
        matches = e.status === EmailStatus.NO_REPLY || e.status === EmailStatus.FOLLOW_UP_DRAFTED;
      } else if (filter === 'SCHEDULED') {
        matches = e.status === EmailStatus.SCHEDULED;
      } else if (filter === 'REPLIED') {
        matches = e.status === EmailStatus.REPLIED;
      }
    }
    if (matches && senderFilter) {
      const s = senderFilter.toLowerCase();
      matches = e.recipientName.toLowerCase().includes(s) || e.recipient.toLowerCase().includes(s);
    }
    if (matches && dateRange.start) {
      matches = new Date(e.sentDate) >= new Date(dateRange.start);
    }
    if (matches && dateRange.end) {
      const endDate = new Date(dateRange.end);
      endDate.setHours(23, 59, 59, 999);
      matches = new Date(e.sentDate) <= endDate;
    }
    return matches;
  });

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTyping = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      if (isTyping && e.key !== 'Escape') return;

      switch (e.key.toLowerCase()) {
        case 'c': {
          e.preventDefault();
          setComposeInitialData(undefined);
          setIsComposing(true);
          break;
        }
        case 'f': {
          if (selectedEmailId) e.preventDefault();
          break;
        }
        case '/': {
          e.preventDefault();
          searchInputRef.current?.focus();
          break;
        }
        case 'j': {
          e.preventDefault();
          if (filteredEmails.length === 0) return;
          const currentIndex = filteredEmails.findIndex(mail => mail.id === selectedEmailId);
          let nextIndex = 0;
          if (currentIndex === -1) {
            nextIndex = 0;
          } else if (currentIndex < filteredEmails.length - 1) {
            nextIndex = currentIndex + 1;
          } else {
            nextIndex = currentIndex;
          }
          setSelectedEmailId(filteredEmails[nextIndex].id);
          break;
        }
        case 'k': {
          e.preventDefault();
          if (filteredEmails.length === 0) return;
          const currentIndex = filteredEmails.findIndex(mail => mail.id === selectedEmailId);
          let prevIndex = 0;
          if (currentIndex === -1) {
            prevIndex = 0; 
          } else if (currentIndex > 0) {
            prevIndex = currentIndex - 1;
          } else {
            prevIndex = 0;
          }
          setSelectedEmailId(filteredEmails[prevIndex].id);
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredEmails, selectedEmailId, isComposing]);

  const stats = {
    total: emails.length,
    pending: emails.filter(e => e.status === EmailStatus.NO_REPLY || e.status === EmailStatus.FOLLOW_UP_DRAFTED).length,
    replied: emails.filter(e => e.status === EmailStatus.REPLIED).length,
    scheduled: emails.filter(e => e.status === EmailStatus.SCHEDULED).length
  };

  useEffect(() => {
    if (zohoConnected) {
      loadEmails();
    }
  }, [zohoConnected, userSettings.useRealApi, userSettings.activeProvider]); // Reload when mode changes

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const loadEmails = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (userSettings.useRealApi) {
         if (userSettings.activeProvider === 'GMAIL') {
            if (!userSettings.googleAccessToken) throw new Error("Google Access Token missing. Please connect in Settings.");
            const googleData = await fetchGoogleEmails(userSettings.googleAccessToken);
            setEmails(googleData);
         } else {
            // Default to ZOHO
            if (!userSettings.zohoAccessToken) throw new Error("Zoho Access Token missing. Please connect in Settings.");
            let accountId = userSettings.zohoAccountId;
            if (!accountId) {
              accountId = await getZohoAccountId(userSettings.zohoAccessToken, userSettings.zohoRegion);
              setUserSettings(prev => ({...prev, zohoAccountId: accountId}));
            }
            const realData = await fetchRealSentEmails(userSettings.zohoAccessToken, accountId, userSettings.zohoRegion);
            setEmails(realData);
         }
      } else {
         // MOCK MODE
         const data = await fetchSentEmails();
         setEmails(data);
      }
    } catch (error: any) {
      console.error("Failed to fetch emails", error);
      let msg = error.message || "Failed to connect to provider.";
      
      // Enhance generic fetch error for clarity
      if (msg === 'Failed to fetch') {
        msg = "Connection Failed (Network Error or CORS).";
      }
      
      setErrorMsg(msg);
      showToast('ERROR', "Sync Failed: " + msg);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (mode: 'SANDBOX' | 'LIVE') => {
    setConnecting(true);
    try {
      // Check for API Key if needed
      // @ts-ignore
      if (typeof window !== 'undefined' && window.aistudio) {
        // @ts-ignore
        const hasKey = await window.aistudio.hasSelectedApiKey();
        if (!hasKey) {
          // @ts-ignore
          await window.aistudio.openSelectKey();
        }
      }
    } catch (e) {
      console.warn("API Key check skipped or failed", e);
    }

    setTimeout(() => {
      if (mode === 'LIVE') {
        setUserSettings(prev => ({ ...prev, useRealApi: true }));
        setZohoConnected(true);
        setIsSettingsOpen(true); // Open settings immediately for live mode configuration
      } else {
        setUserSettings(prev => ({ ...prev, useRealApi: false }));
        setZohoConnected(true);
      }
      setConnecting(false);
    }, 1000);
  };

  const handleCreateCampaign = async (campaignData: Omit<Campaign, 'id' | 'createdAt' | 'status' | 'progress' | 'stats'>) => {
    const isScheduled = campaignData.scheduledAt && new Date(campaignData.scheduledAt) > new Date();
    const status = isScheduled ? 'SCHEDULED' : 'ACTIVE';
    
    // Create new campaign object with default stats
    const newCampaign: Campaign = {
      ...campaignData,
      id: `camp_${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: status,
      progress: 0,
      stats: { sent: 0, clicked: 0, replied: 0, opportunities: 0 }
    };

    // Add to campaigns state
    setCampaigns(prev => [newCampaign, ...prev]);

    // If immediate send (or simulated immediate for this demo)
    if (!isScheduled) {
      try {
        // Process each recipient
        for (const recipient of campaignData.recipients) {
          if (userSettings.useRealApi) {
             if (userSettings.activeProvider === 'GMAIL' && userSettings.googleAccessToken) {
                await sendGoogleEmail(userSettings.googleAccessToken, recipient.email, campaignData.subject, campaignData.body);
             } else if (userSettings.zohoAccessToken && userSettings.zohoAccountId) {
                await sendRealEmail(userSettings.zohoAccessToken, userSettings.zohoAccountId, userSettings.zohoRegion, recipient.email, campaignData.subject, campaignData.body);
             } else {
                throw new Error("Missing API credentials for selected provider.");
             }
             
             // Add to local state immediately for UI feedback
             const newEmail: Email = {
               id: `real_${Date.now()}_${Math.random()}`, recipient: recipient.email, recipientName: recipient.name, company: recipient.company, subject: campaignData.subject, body: campaignData.body, sentDate: new Date().toISOString(), status: EmailStatus.NO_REPLY
             };
             setEmails(prev => [newEmail, ...prev]);
          } else {
             const newEmail = await sendNewEmail(recipient.email, recipient.name, recipient.company, campaignData.subject, campaignData.body, campaignData.autoFollowUps);
             setEmails(prev => [newEmail, ...prev]);
          }
        }
        showToast('SUCCESS', `Campaign "${campaignData.name}" activated!`);
      } catch (error: any) {
        showToast('ERROR', `Failed to send campaign: ${error.message}`);
      }
    } else {
      showToast('SUCCESS', `Campaign "${campaignData.name}" scheduled for ${new Date(campaignData.scheduledAt).toLocaleString()} (EST).`);
    }

    setIsComposing(false);
    setComposeInitialData(undefined);
    setCurrentView('CAMPAIGNS'); 
  };

  const handleDeleteCampaign = (id: string) => {
    if(confirm("Are you sure you want to delete this campaign?")) {
      setCampaigns(prev => prev.filter(c => c.id !== id));
      showToast('SUCCESS', 'Campaign deleted.');
    }
  };

  const handleToggleStatus = (id: string) => {
    setCampaigns(prev => prev.map(c => {
      if (c.id === id) {
        const newStatus = c.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
        return { ...c, status: newStatus };
      }
      return c;
    }));
  };

  const handleDuplicateCampaign = (id: string) => {
    const campaign = campaigns.find(c => c.id === id);
    if (!campaign) return;
    
    const copy: Campaign = {
      ...campaign,
      id: `camp_${Date.now()}`,
      name: `Copy of ${campaign.name}`,
      status: 'DRAFT',
      progress: 0,
      stats: { sent: 0, clicked: 0, replied: 0, opportunities: 0 },
      createdAt: new Date().toISOString()
    };
    
    setCampaigns(prev => [copy, ...prev]);
    showToast('SUCCESS', 'Campaign duplicated as draft.');
  };

  const handleRenameCampaign = (id: string, newName: string) => {
    setCampaigns(prev => prev.map(c => c.id === id ? { ...c, name: newName } : c));
    showToast('SUCCESS', 'Campaign renamed.');
  };

  const handleComposeFromLead = (lead: Lead) => {
    setComposeInitialData({
      email: lead.email,
      name: lead.name,
      company: lead.company
    });
    setIsComposing(true);
    if (window.innerWidth < 768) {
      setIsMobileMenuOpen(false);
    }
  };

  const handleActionComplete = async (date?: string, content?: string) => {
    if (!selectedEmailId || !selectedEmail) return;
    
    const body = content || "Follow-up content";
    
    try {
      if (userSettings.useRealApi) {
        if (!date) {
           // Immediate send
           if (userSettings.activeProvider === 'GMAIL' && userSettings.googleAccessToken) {
              await sendGoogleEmail(userSettings.googleAccessToken, selectedEmail.recipient, `Re: ${selectedEmail.subject}`, body);
           } else if (userSettings.zohoAccessToken && userSettings.zohoAccountId) {
              await sendRealEmail(userSettings.zohoAccessToken, userSettings.zohoAccountId, userSettings.zohoRegion, selectedEmail.recipient, `Re: ${selectedEmail.subject}`, body);
           } else {
              throw new Error("Missing API credentials for selected provider.");
           }
        } else {
           // Real API scheduling implementation would go here (complex)
           console.log("Real API scheduling not fully implemented in demo, performing mock schedule");
        }
      } else {
        await sendFollowUpEmail(selectedEmailId, body, date);
      }

      // Update local UI
      setEmails(prev => prev.map(e => 
        e.id === selectedEmailId 
          ? { 
              ...e, 
              status: date ? EmailStatus.SCHEDULED : EmailStatus.FOLLOW_UP_SENT,
              scheduledDate: date,
              followupHistory: [
                ...(e.followupHistory || []),
                {
                  date: date || new Date().toISOString(),
                  content: body,
                  status: date ? 'SCHEDULED' : 'SENT'
                }
              ]
            } 
          : e
      ));
      setSelectedEmailId(null);
      showToast('SUCCESS', date ? "Follow-up scheduled successfully." : "Follow-up sent successfully.");
    } catch (e: any) {
      showToast('ERROR', `Action failed: ${e.message}`);
    }
  };

  const handleSaveSettings = (newSettings: UserSettings) => {
    setUserSettings(newSettings);
    console.log("Settings saved:", newSettings);
    // Force reload if switching modes
    setLoading(true);
    showToast('SUCCESS', "Configuration saved.");
  };

  const handleViewChange = (view: View) => {
    setCurrentView(view);
    setIsMobileMenuOpen(false);
  };

  if (!zohoConnected) {
    return <LoginScreen onConnect={handleLogin} isConnecting={connecting} />;
  }

  const NavButton = ({ view, icon: Icon, label, isActive, filterValue }: { view: View, icon: any, label: string, isActive: boolean, filterValue?: string }) => {
    const active = isActive && (filterValue ? filter === filterValue : true);
    
    return (
      <button 
        onClick={() => { 
          handleViewChange(view); 
          if (filterValue) { setFilter(filterValue as any); setSearchQuery(''); }
        }} 
        className={`w-full flex items-center px-3 py-3 md:py-2 text-sm font-medium rounded-lg transition-all duration-200 group border-l-2 
          ${active 
            ? 'bg-slate-800 text-white shadow-glow border-brand-400 dark:bg-slate-800/50' 
            : 'border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-white hover:translate-x-1'
          }`}
      >
        <Icon className={`w-5 h-5 md:w-4 md:h-4 mr-3 transition-colors ${active ? 'text-brand-400' : 'text-slate-500 group-hover:text-slate-300'}`} />
        {label}
      </button>
    );
  };

  const SidebarContent = () => (
    <>
      <div className="p-6 flex items-center justify-between space-x-3 text-white">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center shadow-lg shadow-brand-900/50">
            <Layout className="w-5 h-5" />
          </div>
          <span className="font-bold text-lg tracking-tight">YSX Flow</span>
        </div>
        <button onClick={() => setIsMobileMenuOpen(false)} className="md:hidden text-slate-400 hover:text-white p-2">
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="px-4 mb-6">
        <button 
          onClick={() => { setComposeInitialData(undefined); setIsComposing(true); setIsMobileMenuOpen(false); }}
          className="w-full flex items-center justify-center px-4 py-3 bg-white text-brand-900 font-semibold rounded-lg shadow hover:bg-brand-50 transition-all transform hover:scale-105 active:scale-95"
        >
          <Plus className="w-5 h-5 mr-2" />
          Compose
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 space-y-6 custom-scrollbar">
        {/* Campaigns Group */}
        <div>
          <h3 className="px-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Campaigns</h3>
          <nav className="space-y-1">
            <NavButton view="DASHBOARD" icon={Mail} label="Sent Items" isActive={currentView === 'DASHBOARD'} filterValue="NO_REPLY" />
            <NavButton view="DASHBOARD" icon={CalendarClock} label="Scheduled" isActive={currentView === 'DASHBOARD'} filterValue="SCHEDULED" />
            <NavButton view="CAMPAIGNS" icon={Megaphone} label="All Campaigns" isActive={currentView === 'CAMPAIGNS'} />
          </nav>
        </div>

        {/* Library Group */}
        <div>
          <h3 className="px-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Workspace</h3>
          <nav className="space-y-1">
             <NavButton view="LEADS" icon={Users} label="Leads" isActive={currentView === 'LEADS'} />
             <NavButton view="STORY_VAULT" icon={Film} label="Story Vault" isActive={currentView === 'STORY_VAULT'} />
             <NavButton view="BRAND_OS" icon={Palette} label="Brand OS" isActive={currentView === 'BRAND_OS'} />
             <NavButton view="PERFORMANCE" icon={TrendingUp} label="Performance" isActive={currentView === 'PERFORMANCE'} />
             <NavButton view="TEMPLATES" icon={FileText} label="Templates" isActive={currentView === 'TEMPLATES'} />
             <NavButton view="ANALYTICS" icon={BarChart3} label="Analytics" isActive={currentView === 'ANALYTICS'} />
             <NavButton view="INTEGRATIONS" icon={Layers} label="Integrations" isActive={currentView === 'INTEGRATIONS'} />
          </nav>
        </div>

        {/* Settings Group */}
         <div>
          <h3 className="px-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Settings</h3>
          <nav className="space-y-1">
             <button 
              onClick={() => { setIsSettingsOpen(true); setIsMobileMenuOpen(false); }}
              className="w-full flex items-center px-3 py-3 md:py-2 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800/50 hover:text-white hover:translate-x-1 transition-all duration-200 border-l-2 border-transparent"
             >
               <Settings className="w-5 h-5 md:w-4 md:h-4 mr-3 text-slate-500 group-hover:text-slate-300" />
               Configuration
             </button>
          </nav>
        </div>
      </div>

      <div className="p-4 border-t border-slate-800/50 space-y-4 bg-slate-900/50 backdrop-blur-sm">
        <button 
          onClick={() => setDarkMode(!darkMode)}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800/50 text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <div className="flex items-center">
            {darkMode ? <Moon className="w-3.5 h-3.5 mr-2" /> : <Sun className="w-3.5 h-3.5 mr-2" />}
            <span>{darkMode ? 'Dark Mode' : 'Light Mode'}</span>
          </div>
          <div className={`w-8 h-4 rounded-full relative transition-colors ${darkMode ? 'bg-brand-600' : 'bg-slate-600'}`}>
            <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${darkMode ? 'left-4.5' : 'left-0.5'}`} style={{left: darkMode ? '18px' : '2px'}} />
          </div>
        </button>

        <div className="flex items-center group cursor-pointer pb-safe">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-brand-400 to-purple-500 flex items-center justify-center text-white font-bold text-xs shadow-lg transition-transform group-hover:scale-110">
            JD
          </div>
          <div className="ml-3 transition-opacity opacity-80 group-hover:opacity-100">
            <p className="text-sm font-medium text-white">{userSettings.emailSignature.split('\n')[0]}</p>
            <p className="text-xs text-slate-500">Synced: Just now</p>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 overflow-hidden font-sans animate-in fade-in duration-500 transition-colors duration-300 relative">
      
      {/* Notification Toast */}
      {notification && (
        <div className="fixed top-4 right-4 z-[100] animate-in slide-in-from-top-4 fade-in duration-300">
           <div className={`flex items-center p-4 rounded-xl shadow-2xl border ${
             notification.type === 'SUCCESS' 
               ? 'bg-white dark:bg-slate-800 border-green-100 dark:border-green-900/50 text-slate-800 dark:text-white' 
               : 'bg-white dark:bg-slate-800 border-red-100 dark:border-red-900/50 text-slate-800 dark:text-white'
           }`}>
             <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-3 ${
               notification.type === 'SUCCESS' 
                 ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400' 
                 : 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'
             }`}>
                {notification.type === 'SUCCESS' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
             </div>
             <div>
               <h4 className={`text-sm font-bold ${notification.type === 'SUCCESS' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                 {notification.type === 'SUCCESS' ? 'Success' : 'Error'}
               </h4>
               <p className="text-xs text-slate-500 dark:text-slate-400">{notification.message}</p>
             </div>
             <button onClick={() => setNotification(null)} className="ml-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
                <X className="w-4 h-4" />
             </button>
           </div>
        </div>
      )}

      {/* Ambient Background for Premium Dark Mode */}
      {darkMode && (
        <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
           <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-brand-900/10 blur-[120px]"></div>
           <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-purple-900/10 blur-[120px]"></div>
        </div>
      )}

      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)}
        settings={userSettings}
        onSave={handleSaveSettings}
      />

      {isComposing && (
        <ComposeNewEmail 
          onClose={() => { setIsComposing(false); setComposeInitialData(undefined); }} 
          onSend={handleCreateCampaign} 
          initialRecipientEmail={composeInitialData?.email}
          initialRecipientName={composeInitialData?.name}
          initialCompany={composeInitialData?.company}
        />
      )}

      <aside className="w-64 bg-slate-900 dark:bg-slate-950/80 backdrop-blur-xl text-slate-300 flex-shrink-0 hidden md:flex flex-col border-r border-slate-800/50 animate-in slide-in-from-left duration-500 z-20 relative">
        <SidebarContent />
      </aside>

      {/* Mobile Menu Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)} />
          <aside className="relative w-72 h-full bg-slate-900 dark:bg-slate-950 text-slate-300 flex flex-col border-r border-slate-800 shadow-2xl animate-in slide-in-from-left duration-300">
             <SidebarContent />
          </aside>
        </div>
      )}

      <main className="flex-1 flex flex-col min-w-0 bg-white dark:bg-transparent relative z-10 transition-colors duration-300">
        <header className="h-14 md:h-16 border-b border-slate-200 dark:border-slate-800/50 flex items-center justify-between px-4 md:px-6 bg-white dark:bg-slate-950/50 backdrop-blur-sm animate-in slide-in-from-top duration-500 z-20 relative gap-3 md:gap-4">
          
          <div className="flex items-center gap-3 md:gap-4 overflow-hidden">
            <button 
              onClick={() => setIsMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white rounded-lg active:bg-slate-100 dark:active:bg-slate-800"
            >
              <Menu className="w-6 h-6" />
            </button>

            <h1 className="text-lg md:text-xl font-semibold text-slate-800 dark:text-white truncate">
              {currentView === 'DASHBOARD' ? 'Dashboard' : 
               currentView === 'TEMPLATES' ? 'Templates' :
               currentView === 'ANALYTICS' ? 'Analytics' : 
               currentView === 'DOCUMENTATION' ? 'Docs' : 
               currentView === 'LEADS' ? 'Leads' : 
               currentView === 'BRAND_OS' ? 'Brand OS' : 
               currentView === 'STORY_VAULT' ? 'Story Vault' : 
               currentView === 'CAMPAIGNS' ? 'Campaigns' :
               currentView === 'PERFORMANCE' ? 'Performance' : 'Integrations'}
            </h1>
          </div>
          
          {currentView === 'DASHBOARD' && (
            <div className="hidden md:block flex-1 max-w-xl lg:max-w-2xl relative group mx-4">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-slate-400 group-focus-within:text-brand-500 transition-colors" />
              </div>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search emails... (/)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="block w-full pl-10 pr-10 py-2 border border-slate-200 dark:border-slate-700/50 rounded-lg leading-5 bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 sm:text-sm transition-all shadow-sm"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          <div className="flex items-center space-x-1 md:space-x-4 shrink-0">
             {userSettings.useRealApi ? (
                <span className="hidden md:flex text-xs font-medium text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/20 px-2 py-1 rounded items-center animate-pulse-slow border border-purple-200 dark:border-purple-800">
                  <PlugZap className="w-3 h-3 mr-1" /> {userSettings.activeProvider === 'GMAIL' ? 'Gmail Live' : 'Zoho Live'}
                </span>
             ) : (
                <span className="hidden md:flex text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/50 px-2 py-1 rounded items-center border border-slate-200 dark:border-slate-700">
                  <span className="w-2 h-2 bg-green-500 rounded-full mr-2 shadow-[0_0_5px_rgba(34,197,94,0.5)]"></span>
                  Simulated
                </span>
             )}
             <button onClick={loadEmails} className="p-2 text-slate-400 hover:text-brand-600 transition-all hover:rotate-180 duration-500 rounded-lg active:bg-slate-100 dark:active:bg-slate-800" title="Sync Now">
               <RefreshCcw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
             </button>
          </div>
        </header>
        
        {currentView === 'TEMPLATES' && <TemplatesView />}
        {currentView === 'ANALYTICS' && <AnalyticsView />}
        {currentView === 'INTEGRATIONS' && <IntegrationsView onViewDocumentation={() => setCurrentView('DOCUMENTATION')} isSandbox={!userSettings.useRealApi} onFixConnection={() => setIsSettingsOpen(true)} errorMsg={errorMsg} />}
        {currentView === 'DOCUMENTATION' && <DocumentationView onBack={() => setCurrentView('INTEGRATIONS')} />}
        {currentView === 'LEADS' && <LeadsView onCompose={handleComposeFromLead} />}
        {currentView === 'BRAND_OS' && <BrandOSView />}
        {currentView === 'PERFORMANCE' && <PerformanceView />}
        {currentView === 'STORY_VAULT' && <StoryVaultView />}
        {currentView === 'CAMPAIGNS' && (
          <CampaignsListView 
            campaigns={campaigns} 
            onDelete={handleDeleteCampaign}
            onToggleStatus={handleToggleStatus}
            onDuplicate={handleDuplicateCampaign}
            onRename={handleRenameCampaign}
            onNewCampaign={() => {
              setComposeInitialData(undefined);
              setIsComposing(true);
            }}
          />
        )}
        
        {currentView === 'DASHBOARD' && (
          <>
            {/* Dashboard Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800/50 backdrop-blur-sm">
              <div 
                onClick={() => { setFilter('NO_REPLY'); setSearchQuery(''); }}
                className={`bg-slate-50 dark:bg-transparent p-3 md:p-4 flex items-center justify-between group hover:bg-white dark:hover:bg-slate-800/40 transition-all cursor-pointer animate-in slide-in-from-top-4 fade-in duration-500 ${filter === 'NO_REPLY' && !searchQuery ? 'bg-white dark:bg-slate-800/60 shadow-[inset_0_-2px_0_0_#0ea5e9] dark:shadow-[inset_0_-2px_0_0_#0ea5e9]' : ''}`} 
                style={{animationDelay: '0.1s'}}
              >
                <div className="min-w-0">
                  <p className="text-[10px] md:text-xs font-medium text-slate-500 dark:text-slate-400 uppercase truncate">Pending</p>
                  <p className="text-lg md:text-2xl font-bold text-amber-600 dark:text-amber-500 transition-transform group-hover:scale-105 origin-left">{stats.pending}</p>
                </div>
                <AlertCircle className="w-5 h-5 md:w-8 md:h-8 text-amber-200 dark:text-amber-900/30 group-hover:text-amber-400 transition-colors shrink-0 ml-2" />
              </div>
              <div 
                onClick={() => { setFilter('SCHEDULED'); setSearchQuery(''); }}
                className={`bg-slate-50 dark:bg-transparent p-3 md:p-4 flex items-center justify-between group hover:bg-white dark:hover:bg-slate-800/40 transition-all cursor-pointer animate-in slide-in-from-top-4 fade-in duration-500 ${filter === 'SCHEDULED' && !searchQuery ? 'bg-white dark:bg-slate-800/60 shadow-[inset_0_-2px_0_0_#a855f7] dark:shadow-[inset_0_-2px_0_0_#a855f7]' : ''}`} 
                style={{animationDelay: '0.2s'}}
              >
                <div className="min-w-0">
                  <p className="text-[10px] md:text-xs font-medium text-slate-500 dark:text-slate-400 uppercase truncate">Scheduled</p>
                  <p className="text-lg md:text-2xl font-bold text-purple-600 dark:text-purple-500 transition-transform group-hover:scale-105 origin-left">{stats.scheduled}</p>
                </div>
                <CalendarClock className="w-5 h-5 md:w-8 md:h-8 text-purple-200 dark:text-purple-900/30 group-hover:text-purple-400 transition-colors shrink-0 ml-2" />
              </div>
              <div 
                onClick={() => { setFilter('REPLIED'); setSearchQuery(''); }}
                className={`bg-slate-50 dark:bg-transparent p-3 md:p-4 flex items-center justify-between group hover:bg-white dark:hover:bg-slate-800/40 transition-all cursor-pointer animate-in slide-in-from-top-4 fade-in duration-500 ${filter === 'REPLIED' && !searchQuery ? 'bg-white dark:bg-slate-800/60 shadow-[inset_0_-2px_0_0_#22c55e] dark:shadow-[inset_0_-2px_0_0_#22c55e]' : ''}`} 
                style={{animationDelay: '0.3s'}}
              >
                <div className="min-w-0">
                  <p className="text-[10px] md:text-xs font-medium text-slate-500 dark:text-slate-400 uppercase truncate">Replied</p>
                  <p className="text-lg md:text-2xl font-bold text-green-600 dark:text-green-500 transition-transform group-hover:scale-105 origin-left">{stats.replied}</p>
                </div>
                <CheckCircle2 className="w-5 h-5 md:w-8 md:h-8 text-green-200 dark:text-green-900/30 group-hover:text-green-400 transition-colors shrink-0 ml-2" />
              </div>
              <div 
                onClick={() => { setFilter('ALL'); setSearchQuery(''); }}
                className={`bg-slate-50 dark:bg-transparent p-3 md:p-4 flex items-center justify-between group hover:bg-white dark:hover:bg-slate-800/40 transition-all cursor-pointer animate-in slide-in-from-top-4 fade-in duration-500 ${filter === 'ALL' && !searchQuery ? 'bg-white dark:bg-slate-800/60 shadow-[inset_0_-2px_0_0_#64748b] dark:shadow-[inset_0_-2px_0_0_#64748b]' : ''}`} 
                style={{animationDelay: '0.4s'}}
              >
                <div className="min-w-0">
                  <p className="text-[10px] md:text-xs font-medium text-slate-500 dark:text-slate-400 uppercase truncate">Total</p>
                  <p className="text-lg md:text-2xl font-bold text-slate-700 dark:text-slate-300 transition-transform group-hover:scale-105 origin-left">{stats.total}</p>
                </div>
                <Mail className="w-5 h-5 md:w-8 md:h-8 text-slate-200 dark:text-slate-700/50 group-hover:text-slate-400 transition-colors shrink-0 ml-2" />
              </div>
            </div>

            <div className="flex-1 flex overflow-hidden relative">
              {/* Left Panel: List View */}
              <div className={`${selectedEmailId ? 'hidden md:flex md:w-1/2 lg:w-2/5' : 'flex w-full'} border-r border-slate-200 dark:border-slate-800/50 flex-col bg-white dark:bg-transparent animate-in slide-in-from-left duration-300`}>
                <div className="p-3 md:p-4 border-b border-slate-200 dark:border-slate-800/50 bg-white dark:bg-slate-950/40 backdrop-blur-sm sticky top-0 z-10 shadow-sm dark:shadow-none">
                  {/* Mobile Search Bar */}
                  <div className="md:hidden mb-3 relative">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search emails..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                    />
                  </div>

                  <div className="flex space-x-2 mb-2 overflow-x-auto no-scrollbar pb-1 md:pb-0">
                    {['NO_REPLY', 'SCHEDULED', 'REPLIED', 'ALL'].map((f) => (
                      <button 
                        key={f}
                        onClick={() => { setFilter(f as any); setSearchQuery(''); }}
                        className={`flex-shrink-0 flex-1 text-xs font-medium px-3 py-1.5 rounded-md transition-all duration-200 active:scale-95 whitespace-nowrap ${filter === f && !searchQuery ? 'bg-slate-800 text-white shadow-md dark:bg-slate-800 dark:shadow-glow border border-transparent dark:border-slate-700' : 'bg-slate-100 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'}`}
                      >
                        {f === 'NO_REPLY' ? 'Pending' : f === 'SCHEDULED' ? 'Sched' : f === 'REPLIED' ? 'Replied' : 'All'}
                      </button>
                    ))}
                    <button 
                      onClick={() => setShowFilters(!showFilters)}
                      className={`px-2.5 rounded-md transition-colors flex-shrink-0 ${showFilters || senderFilter || dateRange.start || dateRange.end ? 'bg-brand-100 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 border border-brand-200 dark:border-brand-800' : 'bg-slate-100 dark:bg-slate-800/50 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                      title="Filter Options"
                    >
                      <Filter className="w-4 h-4" />
                    </button>
                  </div>

                  {(showFilters || senderFilter || dateRange.start || dateRange.end) && (
                    <div className={`mb-2 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-3 animate-in slide-in-from-top-2 text-sm ${!showFilters ? 'hidden' : ''}`}>
                      <div className="flex items-center space-x-2">
                         <div className="w-8 h-8 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                           <User className="w-4 h-4 text-slate-400" />
                         </div>
                         <input 
                            type="text" 
                            placeholder="Filter by sender..."
                            value={senderFilter}
                            onChange={(e) => setSenderFilter(e.target.value)}
                            className="w-full p-1.5 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded outline-none focus:border-brand-500 text-slate-700 dark:text-slate-200 placeholder-slate-400"
                         />
                      </div>
                      <div className="flex items-center space-x-2">
                         <div className="w-8 h-8 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                           <Calendar className="w-4 h-4 text-slate-400" />
                         </div>
                         <div className="flex-1 flex items-center space-x-2">
                           <input 
                              type="date" 
                              value={dateRange.start}
                              onChange={(e) => setDateRange(prev => ({...prev, start: e.target.value}))}
                              className="w-full p-1.5 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded outline-none focus:border-brand-500 text-slate-700 dark:text-slate-200 text-xs"
                           />
                           <span className="text-slate-400">-</span>
                           <input 
                              type="date" 
                              value={dateRange.end}
                              onChange={(e) => setDateRange(prev => ({...prev, end: e.target.value}))}
                              className="w-full p-1.5 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded outline-none focus:border-brand-500 text-slate-700 dark:text-slate-200 text-xs"
                           />
                         </div>
                      </div>
                      {(senderFilter || dateRange.start || dateRange.end) && (
                        <button 
                          onClick={() => { setSenderFilter(''); setDateRange({start:'', end:''}); }}
                          className="w-full py-1 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 bg-slate-100 dark:bg-slate-800/50 rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                        >
                          Clear Advanced Filters
                        </button>
                      )}
                    </div>
                  )}

                  {errorMsg && (
                    <div className="mt-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 p-3 rounded-lg text-xs flex items-start animate-in fade-in">
                      <AlertCircle className="w-4 h-4 mr-2 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="font-medium">{errorMsg}</p>
                        {/* Specific UI for CORS or Network errors */}
                        {(errorMsg.includes('CORS') || errorMsg.includes('Failed to fetch') || errorMsg.includes('Network')) && (
                           <div className="mt-2">
                              <button 
                                onClick={() => {
                                   // Force switch to simulation mode and reload
                                   const updated = {...userSettings, useRealApi: false};
                                   setUserSettings(updated);
                                   localStorage.setItem('ysxflow_settings', JSON.stringify(updated));
                                   window.location.reload();
                                }}
                                className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-800 rounded text-red-700 dark:text-red-300 font-bold hover:bg-red-50 dark:hover:bg-red-900/40 transition-colors flex items-center"
                              >
                                 <RotateCcw className="w-3 h-3 mr-1.5" /> Switch to Simulation Mode
                              </button>
                           </div>
                        )}
                      </div>
                    </div>
                  )}

                  {searchQuery && (
                    <div className="mt-2 text-xs text-brand-600 dark:text-brand-400 font-medium flex items-center animate-in fade-in">
                      <Search className="w-3 h-3 mr-1" />
                      Results for "{searchQuery}"
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto bg-white dark:bg-transparent scroll-smooth custom-scrollbar">
                  {loading ? (
                    <div className="flex flex-col items-center justify-center h-40 space-y-3 animate-pulse">
                      <RefreshCcw className="w-6 h-6 text-brand-500 animate-spin" />
                      <p className="text-sm text-slate-400">{userSettings.useRealApi ? (userSettings.activeProvider === 'GMAIL' ? 'Fetching from Gmail...' : 'Fetching from Zoho...') : 'Syncing...'}</p>
                    </div>
                  ) : (
                    filteredEmails.map((email, index) => (
                      <div key={email.id} style={{ animationDelay: `${index * 0.05}s` }} className="animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards">
                        <EmailCard 
                          email={email} 
                          isSelected={selectedEmailId === email.id}
                          onClick={() => setSelectedEmailId(email.id)}
                        />
                      </div>
                    ))
                  )}
                  {!loading && filteredEmails.length === 0 && (
                    <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-sm animate-in fade-in zoom-in-95">
                      {searchQuery 
                        ? 'No emails found matching your search.' 
                        : 'No emails found matching your filters.'}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Panel: Detail View */}
              <div className={`${selectedEmailId ? 'absolute inset-0 z-30 md:static md:w-1/2 lg:w-3/5 block' : 'hidden md:block md:w-1/2 lg:w-3/5'} bg-slate-50 dark:bg-transparent relative overflow-hidden flex flex-col`}>
                {selectedEmail ? (
                  <div className="absolute inset-0 flex flex-col bg-white dark:bg-slate-950/90 backdrop-blur-md md:bg-transparent">
                    <div className="flex-1 p-4 md:p-8 overflow-y-auto animate-in slide-in-from-right duration-300 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">
                      {/* Mobile Back Button */}
                      <button 
                        onClick={() => setSelectedEmailId(null)}
                        className="md:hidden mb-4 flex items-center text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white p-2 -ml-2 rounded-lg active:bg-slate-100 dark:active:bg-slate-800"
                      >
                        <ChevronLeft className="w-4 h-4 mr-1" />
                        Back to List
                      </button>

                      <div className="bg-white dark:bg-slate-900/60 shadow-sm border border-slate-200 dark:border-slate-700/50 rounded-xl p-5 md:p-8 mb-6 transition-shadow hover:shadow-md">
                        <div className="flex justify-between items-start mb-6">
                            <div>
                              <h2 className="text-lg md:text-xl font-bold text-slate-900 dark:text-white mb-2 leading-snug break-words">{selectedEmail.subject}</h2>
                              <div className="flex flex-wrap items-center text-sm text-slate-500 dark:text-slate-400 gap-y-1 gap-x-2">
                                <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-600 dark:text-slate-300 truncate max-w-[200px]">To: {selectedEmail.recipientName}</span>
                                <span className="hidden md:inline text-slate-300 dark:text-slate-600">•</span>
                                <span>{new Date(selectedEmail.sentDate).toLocaleDateString()}</span>
                              </div>
                            </div>
                            <div className="hidden md:block bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 px-3 py-1 rounded-full text-xs font-medium shadow-sm shrink-0 ml-2">
                              {selectedEmail.provider === 'GMAIL' ? 'Gmail' : selectedEmail.provider === 'ZOHO' ? 'Zoho' : 'Original'}
                            </div>
                        </div>
                        <div className="prose prose-slate dark:prose-invert prose-sm max-w-none text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed break-words">
                          {selectedEmail.body}
                        </div>
                      </div>

                      <div className="flex justify-center pb-24 md:pb-0">
                        <button 
                          className="hidden md:flex items-center space-x-2 text-slate-400 dark:text-slate-500 text-sm opacity-50 cursor-default"
                        >
                          <span>Email selected. Use panel to reply.</span>
                        </button>
                      </div>
                    </div>

                    <div className="absolute inset-0 z-20 pointer-events-none">
                      <div className="pointer-events-auto h-full">
                        <ComposeFollowUp 
                            email={selectedEmail} 
                            onClose={() => setSelectedEmailId(null)}
                            onComplete={handleActionComplete}
                            signature={userSettings.emailSignature}
                            defaultTone={userSettings.defaultTone}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 p-8 animate-in fade-in zoom-in-95 duration-500">
                    <div className="w-16 h-16 md:w-20 md:h-20 bg-slate-200/50 dark:bg-slate-800/30 rounded-full flex items-center justify-center mb-6 animate-bounce-slow backdrop-blur-sm">
                      <Mail className="w-8 h-8 md:w-10 md:h-10 text-slate-400/70 dark:text-slate-500/70" />
                    </div>
                    <p className="text-base md:text-lg font-medium text-slate-600 dark:text-slate-300 text-center">Select an email to view details</p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default App;