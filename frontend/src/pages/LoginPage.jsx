import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck, AlertTriangle, Wallet, Sparkles, ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../utils/format';

export default function LoginPage() {
  const { isAuthenticated, login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('admin@festguard.edu');
  const [password, setPassword] = useState('Admin@123');
  const [role, setRole] = useState('admin');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password, role);
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Authentication failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPw) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPw);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] grid lg:grid-cols-12">
      {/* Left Hero Panel (Dark Navy) */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 bg-navy-900 text-white relative overflow-hidden p-12 flex-col justify-between">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-blue-600/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-xl shadow-blue-950/60">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-display font-extrabold text-2xl tracking-tight leading-none">
              FestGuard
            </h1>
            <p className="text-xs uppercase tracking-[0.2em] text-blue-300 mt-1">
              Smart College Fest Crisis Manager
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl my-auto py-8">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-blue-200 mb-6">
            Problem 3 · Hackathon Command Center
          </span>
          <h2 className="font-display text-4xl xl:text-5xl font-extrabold leading-[1.1] tracking-tight">
            Prevent budget overruns & scheduling crises before showtime.
          </h2>
          <p className="mt-5 text-base text-slate-300 leading-relaxed">
            A unified operational console for managing your <span className="text-white font-semibold">₹5,00,000</span> festival budget, <span className="text-white font-semibold">20 events</span> across 3 tracks, <span className="text-white font-semibold">10 volunteers</span>, and shared inventory — backed by real-time rule-based detection and Gemini AI advice.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <Wallet className="w-5 h-5 text-emerald-400 mb-2" />
              <p className="text-lg font-extrabold tabular-nums">₹5,00,000</p>
              <p className="text-xs text-slate-400">Live budget guard</p>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <AlertTriangle className="w-5 h-5 text-amber-400 mb-2" />
              <p className="text-lg font-extrabold">Real-Time</p>
              <p className="text-xs text-slate-400">Conflict & overrun scans</p>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <Sparkles className="w-5 h-5 text-indigo-400 mb-2" />
              <p className="text-lg font-extrabold">AI + Rules</p>
              <p className="text-xs text-slate-400">Actionable playbooks</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-5">
          <span>AuroraFest 2026 · Live Demo Edition</span>
          <span>React · Express · MongoDB · JWT · Gemini</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md animate-fade-in">
          {/* Mobile Brand */}
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="w-10 h-10 rounded-xl bg-navy-900 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h1 className="font-display font-extrabold text-xl text-navy-900 leading-none">FestGuard</h1>
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Crisis Manager</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/60 p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-extrabold text-slate-900">
                {mode === 'login' ? 'Welcome back' : 'Create account'}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {mode === 'login'
                  ? 'Sign in to access the FestGuard command center.'
                  : 'Register a new administrator or coordinator account.'}
              </p>
            </div>

            {/* Mode Switch */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Register
              </button>
            </div>

            {error && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Rohan Sharma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@festguard.edu"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password visibility"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700"
                  >
                    <option value="admin">Festival Administrator</option>
                    <option value="coordinator">Event Coordinator</option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-3 px-4 rounded-xl bg-navy-900 text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-navy-800 disabled:opacity-60 transition-all shadow-lg shadow-navy-900/20"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Please wait...</span>
                  </>
                ) : (
                  <>
                    <span>{mode === 'login' ? 'Sign In to Dashboard' : 'Create Account'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* Demo Credentials */}
            <div className="mt-6 pt-5 border-t border-slate-200">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                Quick Demo Access
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('admin@festguard.edu', 'Admin@123')}
                  className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-navy-600 hover:bg-slate-50 transition-colors"
                >
                  <p className="text-xs font-bold text-slate-800">Admin Demo</p>
                  <p className="text-[11px] text-slate-500 truncate">admin@festguard.edu</p>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('coord@festguard.edu', 'Coord@123')}
                  className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-navy-600 hover:bg-slate-50 transition-colors"
                >
                  <p className="text-xs font-bold text-slate-800">Coordinator Demo</p>
                  <p className="text-[11px] text-slate-500 truncate">coord@festguard.edu</p>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
