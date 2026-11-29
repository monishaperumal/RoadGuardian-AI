import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield, Map, Brain, AlertTriangle, Navigation, Camera, Users, Bell,
  ChevronRight, Star, Zap, Eye, Radio, ArrowRight, CheckCircle, Phone
} from 'lucide-react';

const stats = [
  { value: '50K+', label: 'Hazards Reported' },
  { value: '98.2%', label: 'Accuracy Rate' },
  { value: '120+', label: 'Cities Covered' },
  { value: '24/7', label: 'AI Monitoring' },
];

const features = [
  { icon: Brain, title: 'Guardian Intelligence', desc: 'AI-powered safety agent that understands road situations and delivers actionable recommendations in real time.', color: 'from-cyan-500 to-teal-500' },
  { icon: Map, title: 'Risk Radar Map', desc: 'Interactive hazard map showing potholes, accidents, flooding, and more — color-coded by severity.', color: 'from-blue-500 to-cyan-500' },
  { icon: Navigation, title: 'Safe Route Planner', desc: 'Compare routes using reported hazards, road conditions, and historical patterns.', color: 'from-teal-500 to-green-500' },
  { icon: AlertTriangle, title: 'Smart Incident Reporting', desc: 'Report road hazards with photos, location pinning, and community upvoting.', color: 'from-orange-500 to-amber-500' },
  { icon: Camera, title: 'Vision Road Analyzer', desc: 'Upload road images for AI-assisted hazard detection and safety assessment.', color: 'from-purple-500 to-pink-500' },
  { icon: Phone, title: 'Emergency SOS', desc: 'Instant access to emergency guidance, contacts, and situation assistance.', color: 'from-red-500 to-orange-500' },
];

const steps = [
  { step: '01', title: 'Create Your Account', desc: 'Sign up in seconds with your email. Your data stays secure and private.' },
  { step: '02', title: 'Report or Ask', desc: 'Submit a road hazard or chat with Guardian Intelligence about any safety concern.' },
  { step: '03', title: 'Get Guided', desc: 'Receive AI-powered safety recommendations, route alternatives, and emergency guidance.' },
  { step: '04', title: 'Stay Protected', desc: 'Track reports, monitor your area, and keep your community safer together.' },
];

// Animated road particles
function RoadParticle({ delay, duration, left }: { delay: number; duration: number; left: string }) {
  return (
    <div
      className="absolute w-1 h-8 bg-gradient-to-b from-cyan-400/60 to-transparent rounded-full"
      style={{
        left,
        animation: `roadParticle ${duration}s ${delay}s linear infinite`,
        top: '-40px',
      }}
    />
  );
}

export default function LandingPage() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[#020817] overflow-x-hidden">
      <style>{`
        @keyframes roadParticle {
          0% { transform: translateY(-40px); opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { transform: translateY(110vh); opacity: 0; }
        }
      `}</style>

      {/* Navbar */}
      <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled ? 'bg-[#020817]/95 backdrop-blur-xl border-b border-white/10' : ''}`}>
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-teal-500 flex items-center justify-center shadow-lg shadow-cyan-500/30">
              <Shield size={18} className="text-white" />
            </div>
            <div>
              <span className="font-bold text-white">Road Guardian</span>
              <span className="text-cyan-400 font-bold"> AI</span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-8 text-sm text-gray-400">
            <a href="#features" className="hover:text-cyan-400 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-cyan-400 transition-colors">How It Works</a>
            <a href="#stats" className="hover:text-cyan-400 transition-colors">Impact</a>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/login" className="px-4 py-2 text-sm text-gray-300 hover:text-white transition-colors font-medium">
              Sign In
            </Link>
            <Link to="/signup" className="btn-primary py-2 text-sm">
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden pt-16">
        {/* Background gradient */}
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-gradient-to-br from-[#020817] via-[#0a1628] to-[#020817]" />
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-blue-500/8 rounded-full blur-3xl" />
        </div>

        {/* Road particles */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {[...Array(12)].map((_, i) => (
            <RoadParticle key={i} delay={i * 0.8} duration={4 + (i % 3)} left={`${8 + i * 8}%`} />
          ))}
        </div>

        {/* Grid overlay */}
        <div className="absolute inset-0 opacity-5" style={{
          backgroundImage: 'linear-gradient(rgba(34,211,238,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.3) 1px, transparent 1px)',
          backgroundSize: '60px 60px'
        }} />

        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center animate-fade-in">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-sm font-medium mb-8">
            <Zap size={14} />
            <span>AI-Powered Road Safety Platform</span>
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold text-white mb-6 leading-tight">
            Road Guardian{' '}
            <span className="gradient-text text-shadow-cyan">AI</span>
          </h1>

          <p className="text-xl md:text-2xl text-gray-300 mb-4 font-light">
            Your Journey. Our Intelligence. Your Safety.
          </p>

          <p className="text-gray-400 max-w-2xl mx-auto mb-12 text-lg leading-relaxed">
            An intelligent AI road safety agent helping drivers, passengers, and communities
            identify hazards, prevent accidents, and navigate safely — powered by collective intelligence.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
            <Link to="/signup" className="btn-primary flex items-center gap-2 text-base px-8 py-4">
              Start Protecting Your Journey
              <ArrowRight size={18} />
            </Link>
            <Link to="/login" className="btn-secondary flex items-center gap-2 text-base px-8 py-4">
              Sign In
              <ChevronRight size={18} />
            </Link>
          </div>

          {/* Feature indicators */}
          <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-gray-400">
            {['Free to use', 'No credit card required', 'AI-powered safety'].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <CheckCircle size={14} className="text-cyan-400" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Scroll indicator */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
          <div className="w-6 h-10 rounded-full border-2 border-white/20 flex items-start justify-center pt-2">
            <div className="w-1 h-3 bg-cyan-400 rounded-full animate-pulse" />
          </div>
        </div>
      </section>

      {/* Stats */}
      <section id="stats" className="py-20 relative">
        <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/5 via-transparent to-teal-500/5" />
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {stats.map((stat) => (
              <div key={stat.label} className="glass-card p-8 text-center hover:border-cyan-500/30 transition-all duration-300">
                <div className="text-4xl md:text-5xl font-extrabold gradient-text mb-2">{stat.value}</div>
                <div className="text-gray-400 text-sm">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 max-w-7xl mx-auto px-6">
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-500/10 border border-teal-500/30 text-teal-400 text-sm mb-4">
            <Eye size={14} /> Platform Features
          </div>
          <h2 className="text-4xl font-bold text-white mb-4">
            Everything You Need for <span className="gradient-text">Road Safety</span>
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto">
            A complete AI-driven safety ecosystem built for modern road users.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature) => (
            <div key={feature.title} className="glass-card-hover p-6 group">
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${feature.color} flex items-center justify-center mb-4 shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                <feature.icon size={22} className="text-white" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">{feature.title}</h3>
              <p className="text-gray-400 text-sm leading-relaxed">{feature.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-24 relative">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyan-500/3 to-transparent" />
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-sm mb-4">
              <Radio size={14} /> How It Works
            </div>
            <h2 className="text-4xl font-bold text-white mb-4">
              Simple Steps to <span className="gradient-text">Safer Journeys</span>
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((step, i) => (
              <div key={step.step} className="relative">
                {i < steps.length - 1 && (
                  <div className="hidden lg:block absolute top-8 left-full w-full h-0.5 bg-gradient-to-r from-cyan-500/50 to-transparent z-10" />
                )}
                <div className="glass-card p-6 hover:border-cyan-500/30 transition-all duration-300 relative z-20">
                  <div className="text-4xl font-extrabold gradient-text mb-4">{step.step}</div>
                  <h3 className="text-white font-semibold mb-2">{step.title}</h3>
                  <p className="text-gray-400 text-sm leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 max-w-4xl mx-auto px-6 text-center">
        <div className="glass-card p-12 border-cyan-500/20 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 to-teal-500/5" />
          <div className="relative z-10">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-teal-500 flex items-center justify-center mx-auto mb-6 shadow-xl shadow-cyan-500/30">
              <Shield size={28} className="text-white" />
            </div>
            <h2 className="text-4xl font-bold text-white mb-4">
              Ready to Drive <span className="gradient-text">Smarter?</span>
            </h2>
            <p className="text-gray-400 mb-8 text-lg">
              Join thousands of users making roads safer with AI-powered intelligence.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/signup" className="btn-primary flex items-center gap-2 text-base px-8 py-4">
                Create Free Account <ArrowRight size={18} />
              </Link>
              <Link to="/login" className="btn-secondary text-base px-8 py-4">
                Sign In
              </Link>
            </div>
            <p className="text-xs text-gray-500 mt-6">
              ⚠️ Road Guardian AI provides safety guidance and is not a substitute for emergency services. Always call 911 in emergencies.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8 text-center text-gray-500 text-sm">
        <div className="flex items-center justify-center gap-2 mb-2">
          <Shield size={14} className="text-cyan-400" />
          <span className="text-white font-medium">Road Guardian AI</span>
        </div>
        <p>© 2024 Road Guardian AI · Detect the danger. Understand the risk. Guide the journey. Protect lives.</p>
      </footer>
    </div>
  );
}
