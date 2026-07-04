import { useState } from 'react';
import axios from 'axios';
import { Upload, Activity, ShieldAlert, CheckCircle, BrainCircuit } from 'lucide-react';
import './index.css';
import Dashboard from './components/Dashboard';

function App() {
  const [file, setFile] = useState(null);
  const [modelType, setModelType] = useState('isolation_forest');
  const [loading, setLoading] = useState(false);
  const [taskId, setTaskId] = useState(null);
  const [result, setResult] = useState(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');

  const handleFileChange = (e) => {
    if (e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const checkStatus = async (id) => {
    try {
      const res = await axios.get(`http://localhost:5000/api/status/${id}`);
      if (res.data.state === 'SUCCESS') {
        setResult(res.data.result);
        setLoading(false);
      } else if (res.data.state === 'FAILURE') {
        alert('Analysis failed: ' + res.data.error);
        setLoading(false);
      } else {
        setProgress(res.data.progress || 0);
        setStatus(res.data.status || 'Processing...');
        setTimeout(() => checkStatus(id), 1000);
      }
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('model_type', modelType);

    setLoading(true);
    setResult(null);
    setProgress(0);
    setStatus('Uploading...');

    try {
      const res = await axios.post('http://localhost:5000/api/analyze', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setTaskId(res.data.task_id);
      checkStatus(res.data.task_id);
    } catch (err) {
      alert('Upload failed: ' + (err.response?.data?.error || err.message));
      setLoading(false);
    }
  };

  return (
    <>
      <header className="header">
        <div className="flex items-center gap-4">
          <BrainCircuit size={32} color="#60a5fa" />
          <h1>Anti-Fraud Sentinel</h1>
        </div>
      </header>

      <main className="container">
        {!result && (
          <div className="glass-panel animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto' }}>
            <h2 className="mb-8" style={{ fontSize: '1.5rem', fontWeight: '600' }}>Upload Transaction Data</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">CSV File</label>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px', border: '2px dashed var(--glass-border)', borderRadius: '12px', cursor: 'pointer', background: 'rgba(15, 23, 42, 0.4)' }} onClick={() => document.getElementById('file-upload').click()}>
                  <input id="file-upload" type="file" style={{ display: 'none' }} accept=".csv" onChange={handleFileChange} />
                  <div style={{ textAlign: 'center' }}>
                    <Upload size={48} color="var(--primary)" style={{ marginBottom: '16px' }} />
                    <p>{file ? file.name : 'Click to select a CSV file'}</p>
                  </div>
                </div>
              </div>

              <div className="form-group mt-8">
                <label className="form-label">Detection Algorithm</label>
                <select className="form-select" value={modelType} onChange={(e) => setModelType(e.target.value)}>
                  <optgroup label="Unsupervised (Anomaly Detection)">
                    <option value="isolation_forest">Isolation Forest</option>
                    <option value="local_outlier_factor">Local Outlier Factor</option>
                    <option value="autoencoder">Deep Autoencoder (PyTorch)</option>
                  </optgroup>
                  <optgroup label="Supervised (Uses Labels)">
                    <option value="random_forest">Random Forest</option>
                    <option value="xgboost">XGBoost</option>
                    <option value="lightgbm">LightGBM (Fast)</option>
                  </optgroup>
                </select>
              </div>

              <div className="mt-8">
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading || !file}>
                  {loading ? (
                    <>
                      <Activity className="animate-spin" />
                      {status} {progress}%
                    </>
                  ) : (
                    <>
                      <ShieldAlert /> Run Detection
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {result && <Dashboard result={result} onReset={() => setResult(null)} />}
      </main>
    </>
  );
}

export default App;
