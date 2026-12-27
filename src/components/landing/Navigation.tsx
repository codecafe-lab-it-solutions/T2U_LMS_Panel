import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Menu, X, ChevronDown, ArrowRight, LogIn } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Layers } from 'lucide-react';
import { api } from '../../services/api';
import Logo from './Logo';
import { navigatePublic } from '../../lib/publicRoutes';
import { SHOW_PRODUCTS } from '../../constants/featureFlags';

interface NavigationProps {
  onOpenEnrollModal: (courseId?: string) => void;
  onOpenPartnerModal: () => void;
  onNavigateToHome: () => void;
  onNavigateToAbout: () => void;
  onNavigateToExplore: () => void;
  onNavigateToProducts: () => void;
  onLoginClick: () => void;
  currentPage: string;
}

export default function Navigation({
  onOpenEnrollModal,
  onOpenPartnerModal,
  onNavigateToHome,
  onNavigateToAbout,
  onNavigateToExplore,
  onNavigateToProducts,
  onLoginClick,
  currentPage,
}: NavigationProps) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCoursesOpen, setIsCoursesOpen] = useState(false);
  const [isMobileCoursesOpen, setIsMobileCoursesOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') closeMobile();
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isMobileMenuOpen]);

  const closeMobile = () => setIsMobileMenuOpen(false);

  // Categories come from the real published courses (same query as the Explore page, so it's cached).
  const { data: courses = [] } = useQuery<any[]>({
    queryKey: ['public-courses'],
    queryFn: () => api.courses.list(),
    staleTime: 5 * 60_000,
  });
  const categories = Array.from(new Set(courses.map(c => c.category).filter(Boolean))) as string[];
  const countIn = (cat: string) => courses.filter(c => c.category === cat).length;
  const openCategory = (cat: string) => navigatePublic(`/courses?category=${encodeURIComponent(cat)}`);

  return (
    <>
      <header className="sticky top-0 left-0 right-0 z-50 bg-[#050505]/95 backdrop-blur-md py-2.5 border-b-2 border-[#8b5cf6] shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">

            {/* Logo → Home */}
            <a
              href="/"
              className="flex items-center shrink-0 cursor-pointer transition-opacity hover:opacity-90"
              onClick={(e) => { e.preventDefault(); onNavigateToHome(); }}
              aria-label="T2U Homepage"
            >
              <Logo size="md" className="!w-[140px] sm:!w-[200px] lg:!w-[240px] !h-10 sm:!h-14 lg:!h-20" />
            </a>

            {/* Desktop Nav — 4 links: Home · Courses (dropdown) · About · Products */}
            <nav className="hidden lg:flex items-center space-x-4 xl:space-x-8">

              {/* Home */}
              <button
                onClick={onNavigateToHome}
                className={`text-sm font-medium transition-colors ${
                  currentPage === 'home' ? 'text-brand-coral' : 'text-white/90 hover:text-brand-coral'
                }`}
              >
                Home
              </button>

              {/* About */}
              <button
                onClick={onNavigateToAbout}
                className={`text-sm font-medium transition-colors ${
                  currentPage === 'about' ? 'text-brand-coral' : 'text-white/90 hover:text-brand-coral'
                }`}
              >
                About
              </button>

              {/* Courses — dropdown listing career tracks */}
              <div
                className="relative"
                onMouseEnter={() => setIsCoursesOpen(true)}
                onMouseLeave={() => setIsCoursesOpen(false)}
              >
                <button
                  onClick={onNavigateToExplore}
                  className={`flex items-center space-x-1 text-sm font-medium transition-colors py-2 ${
                    (currentPage === 'explore' || currentPage === 'course') ? 'text-brand-coral' : 'text-white/90 hover:text-brand-coral'
                  }`}
                >
                  <span>Courses</span>
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isCoursesOpen ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {isCoursesOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute top-full left-0 w-80 bg-warm-cream border border-border-tan rounded-2xl shadow-xl p-4 mt-1 z-50 grid gap-2"
                    >
                      <div className="text-[11px] font-sans font-bold text-muted-tan tracking-wider uppercase px-2 mb-1">
                        COURSE CATEGORIES
                      </div>
                      {categories.map((cat) => (
                        <div
                          key={cat}
                          onClick={() => { setIsCoursesOpen(false); openCategory(cat); }}
                          className="flex items-start space-x-3 p-2 rounded-xl hover:bg-border-tan/30 cursor-pointer transition-colors"
                        >
                          <div className="p-2 bg-brand-coral/10 rounded-lg text-brand-coral mt-0.5 shrink-0">
                            <Layers className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-white">{cat}</h4>
                            <p className="text-[11px] text-muted-tan line-clamp-1">{countIn(cat)} {countIn(cat) === 1 ? 'course' : 'courses'}</p>
                          </div>
                        </div>
                      ))}
                      {categories.length === 0 && <div className="text-[11px] text-muted-tan px-2 pb-1">Loading categories…</div>}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Course Bundles */}
              <button
                onClick={() => navigatePublic('/course-bundles')}
                className={`text-sm font-medium transition-colors ${
                  currentPage === 'bundles' || currentPage === 'bundle' ? 'text-brand-coral' : 'text-white/90 hover:text-brand-coral'
                }`}
              >
                Bundles
              </button>

              {/* Products */}
              {SHOW_PRODUCTS && (
                <button
                  onClick={onNavigateToProducts}
                  className={`text-sm font-medium transition-colors ${
                    currentPage === 'products' ? 'text-brand-coral' : 'text-white/90 hover:text-brand-coral'
                  }`}
                >
                  Products
                </button>
              )}
            </nav>

            {/* Desktop Action Buttons */}
            <div className="hidden lg:flex items-center space-x-3">
              <button
                onClick={onLoginClick}
                className="flex items-center space-x-1.5 text-xs font-semibold text-white/80 hover:text-white px-4 py-2.5 rounded-full border border-white/15 hover:border-white/30 transition-all"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
              <button
                onClick={() => onOpenEnrollModal()}
                className="whitespace-nowrap bg-brand-coral text-white text-xs font-semibold px-6 py-3 rounded-full hover:bg-brand-coral/90 hover:scale-[1.03] active:scale-[0.98] transition-all flex items-center space-x-1.5 shadow-md shadow-brand-coral/20"
              >
                <span>Get Started Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Mobile actions: Login + hamburger */}
            <div className="flex lg:hidden items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onLoginClick}
                className="flex items-center gap-1.5 text-xs font-semibold text-white bg-brand-coral hover:bg-brand-coral/90 px-3.5 py-2 rounded-full transition-colors whitespace-nowrap shadow-sm shadow-brand-coral/20"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setIsMobileMenuOpen(true)}
                className="p-2 text-white hover:bg-white/10 rounded-full transition-colors"
              >
                <Menu className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={closeMobile}
              className="fixed inset-0 bg-black/60 z-50 backdrop-blur-sm"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Mobile Navigation Menu"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 h-[100dvh] w-80 max-w-full bg-[#0b0118] z-50 shadow-2xl flex flex-col border-l border-violet-900/40"
            >
              {/* Drawer header */}
              <div className="shrink-0 flex items-center justify-between px-6 pt-5 pb-4 border-b border-violet-900/30">
                <a
                  href="/"
                  className="cursor-pointer inline-block transition-opacity hover:opacity-90"
                  onClick={(e) => { e.preventDefault(); closeMobile(); onNavigateToHome(); }}
                  aria-label="T2U Homepage"
                >
                  <Logo size="sm" className="!w-[160px] !h-10" />
                </a>
                <button type="button" aria-label="Close menu" onClick={closeMobile} className="p-1.5 hover:bg-white/10 rounded-full text-white transition-colors cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable nav links */}
              <nav className="flex-1 overflow-y-auto overscroll-contain px-6 py-4 flex flex-col space-y-1">
                {/* Home */}
                <button
                  onClick={() => { closeMobile(); onNavigateToHome(); }}
                  className={`text-left w-full font-semibold py-3 px-3 rounded-xl transition-colors text-sm ${
                    currentPage === 'home' ? 'text-brand-coral bg-white/5' : 'text-white/90 hover:text-brand-coral hover:bg-white/5'
                  }`}
                >
                  Home
                </button>

                {/* About */}
                <button
                  onClick={() => { closeMobile(); onNavigateToAbout(); }}
                  className={`text-left w-full font-semibold py-3 px-3 rounded-xl transition-colors text-sm ${
                    currentPage === 'about' ? 'text-brand-coral bg-white/5' : 'text-white/90 hover:text-brand-coral hover:bg-white/5'
                  }`}
                >
                  About
                </button>

                {/* Courses (collapsible) */}
                <div className="space-y-1">
                  <div className="flex items-center">
                    <button
                      onClick={() => { closeMobile(); onNavigateToExplore(); }}
                      className={`text-left flex-1 font-semibold py-3 px-3 rounded-xl transition-colors text-sm ${
                        currentPage === 'explore' ? 'text-brand-coral bg-white/5' : 'text-white/90 hover:text-brand-coral hover:bg-white/5'
                      }`}
                    >
                      Courses
                    </button>
                    {categories.length > 0 && (
                      <button
                        type="button"
                        aria-label={isMobileCoursesOpen ? 'Collapse course categories' : 'Expand course categories'}
                        onClick={() => setIsMobileCoursesOpen(v => !v)}
                        className="p-2 text-white/60 hover:text-white rounded-lg"
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isMobileCoursesOpen ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>
                  {isMobileCoursesOpen && (
                    <div className="pl-4 border-l-2 border-violet-800/40 ml-3 space-y-2 pb-1">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          onClick={() => { closeMobile(); openCategory(cat); }}
                          className="block text-[11px] text-white/60 hover:text-brand-coral font-medium py-1 text-left"
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Course Bundles */}
                <button
                  onClick={() => { closeMobile(); navigatePublic('/course-bundles'); }}
                  className={`text-left w-full font-semibold py-3 px-3 rounded-xl transition-colors text-sm ${
                    currentPage === 'bundles' || currentPage === 'bundle' ? 'text-brand-coral bg-white/5' : 'text-white/90 hover:text-brand-coral hover:bg-white/5'
                  }`}
                >
                  Bundles
                </button>

                {/* Products */}
                {SHOW_PRODUCTS && (
                  <button
                    onClick={() => { closeMobile(); onNavigateToProducts(); }}
                    className={`text-left w-full font-semibold py-3 px-3 rounded-xl transition-colors text-sm ${
                      currentPage === 'products' ? 'text-brand-coral bg-white/5' : 'text-white/90 hover:text-brand-coral hover:bg-white/5'
                    }`}
                  >
                    Products
                  </button>
                )}
              </nav>

              {/* Pinned bottom actions (always accessible) */}
              <div className="shrink-0 space-y-2.5 px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-violet-900/30 bg-[#0b0118]">
                <button
                  onClick={() => { closeMobile(); onLoginClick(); }}
                  className="w-full border border-white/25 text-white py-3 rounded-full text-sm font-semibold text-center hover:border-white/40 hover:bg-white/5 transition-colors flex items-center justify-center space-x-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Login to Portal</span>
                </button>
                <button
                  onClick={() => { closeMobile(); onOpenEnrollModal(); }}
                  className="w-full bg-brand-coral text-white py-3 rounded-full text-sm font-bold text-center hover:bg-brand-coral/95 transition-colors flex items-center justify-center space-x-2 shadow-lg shadow-brand-coral/15"
                >
                  <span>Start Learning</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
