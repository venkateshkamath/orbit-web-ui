import { Suspense, lazy, useEffect, useState } from 'react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// Components
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Features from './components/Features';
import Gallery from './components/Gallery';
import HowItWorks from './components/HowItWorks';
import Community from './components/Community';
import FAQ from './components/FAQ';
import Waitlist from './components/Waitlist';
import Footer from './components/Footer';
import WaitlistModal from './components/WaitlistModal';
import Dashboard from './components/Dashboard';
import { AdminAuthProvider, RequireAdmin, RequireModeration } from './auth/AdminAuth';
import NotFound from './components/NotFound';
import PrivacyPolicy from './components/PrivacyPolicy';
import ChildSafety from './components/ChildSafety';
import Feedback from './components/Feedback';
import FeedbackDetail from './components/FeedbackDetail';
import DiscoverMap from './components/DiscoverMap';
import EventShare from './components/EventShare';
import ProfileShare from './components/ProfileShare';

const Reports = lazy(() => import('./components/reports/Reports'));
const BannedUsers = lazy(() => import('./components/reports/BannedUsers'));

gsap.registerPlugin(ScrollTrigger);

function LandingPage({ onJoinWaitlist }) {
  useEffect(() => {
    // Smooth scroll for anchor links
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.querySelector(anchor.getAttribute('href'));
        if (target) target.scrollIntoView({ behavior: 'smooth' });
      });
    });

    // Cleanup ScrollTrigger on unmount
    return () => ScrollTrigger.getAll().forEach((t) => t.kill());
  }, []);

  return (
    <>
      <Navbar onJoinWaitlist={onJoinWaitlist} />
      <main>
        <Hero onJoinWaitlist={onJoinWaitlist} />
        <Gallery />
        <Features />
        <DiscoverMap />
        <HowItWorks />
        <Community />
        <FAQ />
        <Waitlist onJoinWaitlist={onJoinWaitlist} />
      </main>
      <Footer />
    </>
  );
}

export default function App() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const openModal = () => setIsModalOpen(true);
  const closeModal = () => setIsModalOpen(false);

  return (
    <AdminAuthProvider>
    <Router>
      <Routes>
        <Route path='/' element={<LandingPage onJoinWaitlist={openModal} />} />
        {/* Admin area: guarded by a signed session (restored on refresh) */}
        <Route element={<RequireAdmin />}>
          <Route path='/orbit-admin' element={<Dashboard />} />
          <Route
            path='/orbit-admin/reports'
            element={
              <Suspense
                fallback={
                  <div className='dashboard-loading' role='status'>
                    <div className='loader' />
                    <p>Loading Reports…</p>
                  </div>
                }
              >
                <Reports />
              </Suspense>
            }
          />
          <Route
            path='/orbit-admin/banned-users'
            element={
              <Suspense
                fallback={
                  <div className='dashboard-loading' role='status'>
                    <div className='loader' />
                    <p>Loading banned users…</p>
                  </div>
                }
              >
                <RequireModeration>
                  <BannedUsers />
                </RequireModeration>
              </Suspense>
            }
          />
        </Route>
        {/* Redirect old dashboard link to admin */}
        <Route
          path='/dashboard'
          element={<Navigate to='/orbit-admin' replace />}
        />
        <Route path='/privacy-policy' element={<PrivacyPolicy />} />
        <Route path='/child-safety' element={<ChildSafety />} />
        <Route path='/feedback' element={<Feedback />} />
        <Route path='/feedback/:id' element={<FeedbackDetail />} />
        <Route path='/event/:id' element={<EventShare />} />
        <Route path='/user/:id' element={<ProfileShare />} />
        {/* Catch-all 404 Route */}
        <Route path='*' element={<NotFound />} />
      </Routes>
      <WaitlistModal isOpen={isModalOpen} onClose={closeModal} />
    </Router>
    </AdminAuthProvider>
  );
}
