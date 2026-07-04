import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { ArrowLeft, Download, ShieldAlert, CheckCircle } from 'lucide-react';

const COLORS = ['#ef4444', '#10b981']; // Red for Fraud, Green for Legit

export default function Dashboard({ result, onReset }) {
  if (!result) return null;

  const pieData = [
    { name: 'Fraudulent', value: result.detected_fraud },
    { name: 'Legitimate', value: result.detected_legit },
  ];

  const metricsData = result.test_metrics ? [
    { name: 'Accuracy', value: result.test_metrics.accuracy },
    { name: 'Precision', value: result.test_metrics.precision },
    { name: 'Recall', value: result.test_metrics.recall },
    { name: 'F1 Score', value: result.test_metrics.f1_score },
  ] : [
    { name: 'Accuracy', value: result.metrics.accuracy },
    { name: 'Precision', value: result.metrics.precision },
    { name: 'Recall', value: result.metrics.recall },
    { name: 'F1 Score', value: result.metrics.f1_score },
  ];

  return (
    <div className="animate-fade-in flex flex-col gap-4">
      <div className="flex justify-between items-center mb-8">
        <button onClick={onReset} className="btn" style={{ background: 'transparent', border: '1px solid var(--glass-border)', color: 'white' }}>
          <ArrowLeft size={18} /> Back to Upload
        </button>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600' }}>Analysis Results: {result.model_type.toUpperCase().replace('_', ' ')}</h2>
      </div>

      <div className="grid-cols-4">
        <div className="glass-panel stat-card">
          <ShieldAlert size={32} color="#ef4444" style={{ margin: '0 auto 8px' }} />
          <div className="stat-value text-danger">{result.detected_fraud}</div>
          <div className="stat-label">Detected Fraud</div>
        </div>
        <div className="glass-panel stat-card">
          <CheckCircle size={32} color="#10b981" style={{ margin: '0 auto 8px' }} />
          <div className="stat-value text-success">{result.detected_legit}</div>
          <div className="stat-label">Detected Legit</div>
        </div>
        <div className="glass-panel stat-card">
          <div className="stat-value" style={{ color: '#f59e0b' }}>{result.labeled_fraud || 0}</div>
          <div className="stat-label">Actual Fraud</div>
        </div>
        <div className="glass-panel stat-card">
          <div className="stat-value text-primary">{result.metrics.accuracy * 100}%</div>
          <div className="stat-label">Overall Accuracy</div>
        </div>
      </div>

      <div className="grid-cols-2 mt-4">
        <div className="glass-panel" style={{ height: '400px' }}>
          <h3 className="mb-8">Detection Distribution</h3>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                fill="#8884d8"
                paddingAngle={5}
                dataKey="value"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => new Intl.NumberFormat('en').format(value)} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="glass-panel" style={{ height: '400px' }}>
          <h3 className="mb-8">Model Performance Metrics</h3>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={metricsData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#fff' }} />
              <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      
      {result.feature_importance && (
        <div className="glass-panel mt-4" style={{ height: '400px' }}>
          <h3 className="mb-8">Feature Importance</h3>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={result.feature_importance} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis type="number" stroke="#94a3b8" />
              <YAxis dataKey="feature" type="category" stroke="#94a3b8" />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#fff' }} />
              <Bar dataKey="importance" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
