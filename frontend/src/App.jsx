import { useState, useEffect, useRef } from 'react';
import axios from 'axios';

const API_BASE = 'http://localhost:3000/api';

export default function App() {
  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [delay, setDelay] = useState(5);
  const [recipientsText, setRecipientsText] = useState('');
  const [resumeFile, setResumeFile] = useState(null);
  const [csvFile, setCsvFile] = useState(null);

  // Job State
  const [jobId, setJobId] = useState(null);
  const [jobStatus, setJobStatus] = useState('idle');
  const [stats, setStats] = useState({ total: 0, sent: 0, failed: 0, pending: 0 });
  const [recipients, setRecipients] = useState([]);
  const [logs, setLogs] = useState([]);

  const logsEndRef = useRef(null);

  // Auto-scroll logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Polling for job status
  useEffect(() => {
    let interval;
    if (jobId && ['running', 'paused'].includes(jobStatus)) {
      interval = setInterval(async () => {
        try {
          const res = await axios.get(`${API_BASE}/jobs/${jobId}/status`);
          setJobStatus(res.data.status);
          setStats({
            total: res.data.total,
            sent: res.data.sent,
            failed: res.data.failed,
            pending: res.data.pending,
          });
          setLogs(res.data.logs);
          setRecipients(res.data.recipients);
        } catch (e) {
          console.error("Polling error", e);
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [jobId, jobStatus]);

  const handleStart = async () => {
    if (!email || !password || !subject || !body || (!recipientsText && !csvFile)) {
      alert("Please fill all required fields.");
      return;
    }
    
    const formData = new FormData();
    formData.append('email', email);
    formData.append('password', password);
    formData.append('subject', subject);
    formData.append('body', body);
    formData.append('delay', delay);
    formData.append('manualRecipients', recipientsText);
    if (resumeFile) formData.append('resume', resumeFile);
    if (csvFile) formData.append('csv', csvFile);

    try {
      const res = await axios.post(`${API_BASE}/jobs/start`, formData);
      setJobId(res.data.jobId);
      setJobStatus('running');
      setStats({ total: res.data.total, sent: 0, failed: 0, pending: res.data.total });
      setLogs(['Job started...']);
    } catch (e) {
      alert(e.response?.data?.error || "Error starting job");
    }
  };

  const handleAction = async (action) => {
    if (!jobId) return;
    try {
      await axios.post(`${API_BASE}/jobs/${jobId}/${action}`);
      if (action === 'pause') setJobStatus('paused');
      if (action === 'resume') setJobStatus('running');
      if (action === 'stop') setJobStatus('stopped');
    } catch (e) {
      console.error(`Error executing ${action}`);
    }
  };

  const exportFailed = () => {
    const failed = recipients.filter(r => r.status === 'failed');
    if (!failed.length) return alert("No failed emails to export.");
    const content = failed.map(r => `${r.email}|${r.name}`).join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'failed_emails.txt';
    link.click();
  };

  const progressPercent = stats.total === 0 ? 0 : Math.floor(((stats.sent + stats.failed) / stats.total) * 100);

  return (
    <div className="min-h-screen">
      {/* Top Navbar */}
      <div className="bg-[#1a2642] text-white px-4 py-2 flex justify-between items-center text-sm font-bold shadow-md">
        <div>MAILKARO UTILITY v1.0</div>
        <div className="flex gap-4 items-center">
          <span className="font-normal text-gray-400">user: local_admin</span>
        </div>
      </div>

      <div className="max-w-7xl mx-auto flex mt-4 bg-[#252525] border border-gray-700 shadow-sm">
        
        {/* Sidebar */}
        <div className="w-48 bg-[#1e1e1e] border-r border-gray-700 p-2 text-sm flex flex-col gap-2">
          <div className="font-bold border-b border-gray-600 pb-1 mb-1">Navigation</div>
          <a href="#" className="text-[#66b2ff] hover:underline">Dashboard</a>
          <a href="#" className="text-[#66b2ff] hover:underline">Documentation</a>
          <a href="#" className="text-[#66b2ff] hover:underline">Settings</a>
        </div>

        {/* Main Content */}
        <div className="flex-1 p-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Configuration Panel */}
          <div className="space-y-4">
            <div className="border border-gray-600">
              <div className="bg-[#333] p-1 font-bold text-sm border-b border-gray-600">
                1. Authentication
              </div>
              <div className="p-2 grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold mb-1">Gmail Address</label>
                  <input type="email" className="w-full" value={email} onChange={e => setEmail(e.target.value)} disabled={jobStatus !== 'idle'} />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">App Password</label>
                  <input type="password" className="w-full" value={password} onChange={e => setPassword(e.target.value)} disabled={jobStatus !== 'idle'} />
                </div>
              </div>
            </div>

            <div className="border border-gray-600">
              <div className="bg-[#333] p-1 font-bold text-sm border-b border-gray-600">
                2. Email Content
              </div>
              <div className="p-2 space-y-2">
                <div>
                  <label className="block text-xs font-bold mb-1">Subject</label>
                  <input type="text" className="w-full" value={subject} onChange={e => setSubject(e.target.value)} disabled={jobStatus !== 'idle'} />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Custom Body (Appended after "Hi [Name],")</label>
                  <textarea rows="6" className="w-full" value={body} onChange={e => setBody(e.target.value)} disabled={jobStatus !== 'idle'}></textarea>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Attach Resume (PDF)</label>
                  <input type="file" accept=".pdf" className="w-full text-xs" onChange={e => setResumeFile(e.target.files[0])} disabled={jobStatus !== 'idle'} />
                </div>
              </div>
            </div>

            <div className="border border-gray-600">
              <div className="bg-[#333] p-1 font-bold text-sm border-b border-gray-600">
                3. Recipients (Format: email|Name)
              </div>
              <div className="p-2 space-y-2">
                <textarea rows="5" className="w-full" placeholder="john@gmail.com|John&#10;company@corp.com" value={recipientsText} onChange={e => setRecipientsText(e.target.value)} disabled={jobStatus !== 'idle'}></textarea>
                <div className="flex items-center gap-2 mt-2">
                  <label className="text-xs font-bold">Delay (secs):</label>
                  <input type="number" min="1" className="w-16 text-center" value={delay} onChange={e => setDelay(e.target.value)} disabled={jobStatus !== 'idle'} />
                </div>
              </div>
            </div>
          </div>

          {/* Execution Panel */}
          <div className="space-y-4 flex flex-col">
            
            {/* Controls */}
            <div className="border border-gray-600">
              <div className="bg-[#333] p-1 font-bold text-sm border-b border-gray-600">
                Execution Controls
              </div>
              <div className="p-3 flex flex-wrap gap-2 items-center">
                {jobStatus === 'idle' && <button className="btn !bg-green-800" onClick={handleStart}>► Start Sending</button>}
                {jobStatus === 'running' && <button className="btn !bg-yellow-800" onClick={() => handleAction('pause')}>❚❚ Pause</button>}
                {jobStatus === 'paused' && <button className="btn !bg-green-800" onClick={() => handleAction('resume')}>► Resume</button>}
                {['running', 'paused'].includes(jobStatus) && <button className="btn !bg-red-800" onClick={() => handleAction('stop')}>■ Stop</button>}
                
                {['completed', 'stopped'].includes(jobStatus) && (
                  <button className="btn" onClick={() => window.location.reload()}>↺ Reset Utility</button>
                )}
                <button className="btn" onClick={exportFailed}>Export Failed</button>
              </div>
            </div>

            {/* Progress Area */}
            <div className="border border-gray-600">
              <div className="bg-[#333] p-1 font-bold text-sm border-b border-gray-600 flex justify-between">
                <span>Status: {jobStatus.toUpperCase()}</span>
                <span>ETA: {jobStatus === 'running' ? `~${stats.pending * delay}s` : '--'}</span>
              </div>
              <div className="p-2 space-y-2 text-sm font-mono">
                <div className="w-full bg-gray-700 h-4 border border-gray-500 overflow-hidden">
                  <div className="bg-[#66b2ff] h-full transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
                </div>
                <div className="grid grid-cols-4 text-center gap-1">
                  <div className="bg-gray-800 border border-gray-600 p-1">Total: {stats.total}</div>
                  <div className="bg-green-900 border border-green-700 p-1">Sent: {stats.sent}</div>
                  <div className="bg-red-900 border border-red-700 p-1">Failed: {stats.failed}</div>
                  <div className="bg-yellow-900 border border-yellow-700 p-1">Pending: {stats.pending}</div>
                </div>
              </div>
            </div>

            {/* Terminal Logs */}
            <div className="border border-gray-600 flex-1 flex flex-col min-h-[150px]">
              <div className="bg-[#333] p-1 font-bold text-sm border-b border-gray-600">
                System Logs
              </div>
              <div className="bg-[#1e1e1e] text-[#00ff00] p-2 text-xs font-mono overflow-y-auto flex-1 h-[150px]">
                {logs.map((log, i) => (
                  <div key={i} className="whitespace-pre-wrap">{log}</div>
                ))}
                <div ref={logsEndRef} />
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Recipients Table */}
      <div className="max-w-7xl mx-auto mt-4 bg-[#252525] border border-gray-700 shadow-sm p-2">
         <div className="font-bold text-sm mb-2 border-b border-gray-600 pb-1">Recipients Queue</div>
         <div className="max-h-[300px] overflow-y-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-[#333] sticky top-0">
                <tr>
                  <th className="border border-gray-600 p-1 w-1/4">Name</th>
                  <th className="border border-gray-600 p-1 w-1/4">Email</th>
                  <th className="border border-gray-600 p-1 w-1/6">Status</th>
                  <th className="border border-gray-600 p-1">Error</th>
                </tr>
              </thead>
              <tbody>
                {recipients.map((rec, i) => (
                  <tr key={i} className="even:bg-[#2a2a2a]">
                    <td className="border border-gray-600 p-1">{rec.name || '-'}</td>
                    <td className="border border-gray-600 p-1">{rec.email}</td>
                    <td className={`border border-gray-600 p-1 font-bold 
                      ${rec.status === 'sent' ? 'text-green-400' : ''}
                      ${rec.status === 'failed' ? 'text-red-400' : ''}
                      ${rec.status === 'pending' ? 'text-yellow-400' : ''}
                    `}>{rec.status.toUpperCase()}</td>
                    <td className="border border-gray-600 p-1 text-red-500 text-xs truncate max-w-xs">{rec.error || '-'}</td>
                  </tr>
                ))}
                {recipients.length === 0 && (
                  <tr>
                    <td colSpan="4" className="text-center p-4 text-gray-500 italic">No recipients loaded. Start a job to view queue.</td>
                  </tr>
                )}
              </tbody>
            </table>
         </div>
      </div>
    </div>
  );
}