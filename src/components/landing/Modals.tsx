import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, CheckCircle, Smartphone, Mail, User, Building, Send } from 'lucide-react';
import { api } from '../../services/api';
import { getReferralCode } from '../../lib/publicRoutes';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function Modals({ isOpen, onClose }: ModalProps) {
  // Common states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [org, setOrg] = useState('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      // The CRM list shows course_interest, so the request type and subject go there.
      await api.leads.submit({
        full_name: name.trim(),
        mobile: phone.trim(),
        email: email.trim(),
        referred_by: getReferralCode() || undefined,
        course_interest: `Business enquiry: ${org.trim()}`.slice(0, 255),
        source: 'business_enquiry',
      });
      setIsCompleted(true);
    } catch {
      setSubmitError('We could not submit your request. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetStateAndClose = () => {
    setName('');
    setEmail('');
    setPhone('');
    setOrg('');
    setIsCompleted(false);
    setSubmitError(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
        {/* Black backdrop sheet */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.65 }}
          exit={{ opacity: 0 }}
          onClick={resetStateAndClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm"
        />

        {/* Modal card body */}
        <motion.div
          initial={{ scale: 0.9, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 220 }}
          className="bg-[#171421] border border-border-tan card-border-strong w-full max-w-lg rounded-[32px] shadow-2xl relative z-10 text-white flex flex-col"
          style={{ maxHeight: 'calc(100vh - 2rem)' }}
        >
          {/* Header */}
          <div className="p-6 border-b border-border-tan flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="text-[10px] font-mono text-brand-coral font-bold uppercase tracking-widest block bg-brand-coral/10 px-2.5 py-1 rounded-full">
                B2B Regional Partnership
              </span>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={resetStateAndClose}
              className="p-1 hover:bg-border-tan/40 rounded-full text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto flex-1 p-5 sm:p-7">
            <AnimatePresence mode="wait">
              {!isCompleted ? (
                <form onSubmit={handleSubmit} className="space-y-5 text-xs text-white">
                  
                  {/* Corporate Partners Form */}
                  <motion.div
                    key="business"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-4"
                  >
                    <h3 className="text-xl sm:text-2xl font-sans font-extrabold text-white mb-4">
                      Corporate Training Portal
                    </h3>

                    {/* Field: Name */}
                    <div className="space-y-1">
                      <label className="font-bold text-muted-tan uppercase tracking-wide block">Your Full Name:</label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-3.5 w-4 h-4 text-muted-tan/60" />
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="E.g., Rakesh Yadav"
                          className="w-full bg-[#1f1b2e] border border-border-tan focus:border-brand-coral rounded-xl py-3 pl-10 pr-3 font-medium placeholder:text-muted-tan/40 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="font-bold text-muted-tan uppercase tracking-wide block">Email Address:</label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-muted-tan/60" />
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="rakesh@jaipur.com"
                            className="w-full bg-[#1f1b2e] border border-border-tan focus:border-brand-coral rounded-xl py-3 pl-10 pr-3 font-medium placeholder:text-muted-tan/40 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-muted-tan uppercase tracking-wide block">WhatsApp Mobile:</label>
                        <div className="relative">
                          <Smartphone className="absolute left-3.5 top-3.5 w-4 h-4 text-muted-tan/60" />
                          <input
                            type="tel"
                            pattern="[0-9+\s\-]{10,20}"
                            title="Enter a valid mobile number"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="+91 98765 XXXXX"
                            className="w-full bg-[#1f1b2e] border border-border-tan focus:border-brand-coral rounded-xl py-3 pl-10 pr-3 font-medium placeholder:text-muted-tan/40 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-muted-tan uppercase tracking-wide block">Company or Organization Name:</label>
                      <div className="relative">
                        <Building className="absolute left-3.5 top-3.5 w-4 h-4 text-muted-tan/60" />
                        <input
                          type="text"
                          required
                          value={org}
                          onChange={(e) => setOrg(e.target.value)}
                          placeholder="Jaipur Logistics Ltd"
                          className="w-full bg-[#1f1b2e] border border-border-tan focus:border-brand-coral rounded-xl py-3 pl-10 pr-3 font-medium focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="pt-4">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-brand-coral hover:bg-brand-coral/95 disabled:bg-brand-coral/60 text-white font-bold py-3.5 rounded-xl uppercase tracking-wider flex items-center justify-center space-x-2 text-xs cursor-pointer"
                      >
                        {isSubmitting ? (
                          <>
                            <span className="animate-spin inline-block w-4 h-4 rounded-full border-2 border-white border-t-transparent" />
                            <span>Registering Application...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            <span>Submit Partnership Request</span>
                          </>
                        )}
                      </button>
                    </div>
                  </motion.div>

                  {submitError && (
                    <p role="alert" className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 font-semibold">{submitError}</p>
                  )}
                </form>
              ) : (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-center py-8 space-y-6 text-white"
                >
                  <div className="w-16 h-16 bg-emerald-100 text-live-green rounded-full flex items-center justify-center mx-auto text-3xl shadow-lg shadow-emerald-100/30">
                    <CheckCircle className="w-10 h-10 stroke-current text-[#10b981]" />
                  </div>

                  <div className="space-y-2">
                    <span className="text-[10px] uppercase font-mono font-bold tracking-widest text-brand-coral bg-brand-coral/10 px-3 py-1 rounded-full">
                      ★ Request Received
                    </span>
                    <h3 className="text-2xl font-sans font-extrabold text-white mt-2">
                      Application Submitted!
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-tan max-w-sm mx-auto leading-relaxed">
                      Dear <strong>{name}</strong>, your partnership request has been received. Our business team will contact you on WhatsApp at <strong>{phone}</strong>.
                    </p>
                  </div>

                  <button
                    onClick={resetStateAndClose}
                    className="bg-white text-black hover:bg-white/90 text-xs font-bold px-8 py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Got It, Thank You
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

