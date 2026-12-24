import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, CheckCircle, Smartphone, Mail, User, Building, Send, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import { getReferralCode } from '../../lib/publicRoutes';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'business' | 'product';
  productTitle?: string;
}

export default function Modals({ isOpen, onClose, type, productTitle }: ModalProps) {
  // Common states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [org, setOrg] = useState('');
  const [indianState, setIndianState] = useState('Rajasthan');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [leadId, setLeadId] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const indianStates = [
    "Rajasthan", "Delhi", "Maharashtra", "Karnataka", "Uttar Pradesh", "Bihar",
    "Gujarat", "Haryana", "Punjab", "Tamil Nadu", "Telangana", "West Bengal", "Madhya Pradesh"
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      // The CRM list shows course_interest, so the request type and subject go there.
      const subject = type === 'product' ? `Product order: ${productTitle}` : `Business enquiry: ${org.trim()}`;
      const lead = await api.leads.submit({
        full_name: name.trim(),
        mobile: phone.trim(),
        email: email.trim(),
        city: type === 'product' ? indianState : undefined,
        referred_by: getReferralCode() || undefined,
        course_interest: subject.slice(0, 255),
        source: type === 'product' ? 'product_order' : 'business_enquiry',
      });
      setLeadId(lead.id);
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
                {type === 'business' && 'B2B Regional Partnership'}
                {type === 'product' && 'Product Order Request'}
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
                  
                  {/* Product Order Form */}
                  {type === 'product' && (
                    <motion.div
                      key="product"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-4"
                    >
                      <div className="space-y-1.5">
                        <h3 className="text-xl sm:text-2xl font-sans font-black text-white">
                          Order Your Product
                        </h3>
                        <p className="text-muted-tan text-xs">
                          You are ordering: <strong className="text-brand-coral">{productTitle}</strong>
                        </p>
                      </div>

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

                      {/* Grid fields: Contact details */}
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

                      {/* Field: State */}
                      <div className="space-y-1">
                        <label className="font-bold text-muted-tan uppercase tracking-wide block">Select Delivery/Billing State:</label>
                        <select
                          value={indianState}
                          onChange={(e) => setIndianState(e.target.value)}
                          className="w-full bg-[#1f1b2e] border border-border-tan rounded-xl py-3 px-3 font-medium focus:outline-none focus:border-brand-coral"
                        >
                          {indianStates.map(state => (
                            <option key={state} value={state}>{state}</option>
                          ))}
                        </select>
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
                              <span>Processing Order...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-4 h-4" />
                              <span>Confirm Order Request</span>
                            </>
                          )}
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* Corporate Partners Form */}
                  {type === 'business' && (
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
                  )}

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
                      {type === 'product' ? '★ Product Order Reserved' : '★ Request Received'}
                    </span>
                    <h3 className="text-2xl font-sans font-extrabold text-white mt-2">
                      {type === 'product' ? 'Order Request Logged!' : 'Application Submitted!'}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-tan max-w-sm mx-auto leading-relaxed">
                      {type === 'product' ? (
                        <>
                          Dear <strong>{name}</strong>, your order request for <strong>{productTitle}</strong> has been received. Our team will contact you on WhatsApp at <strong>{phone}</strong> to confirm payment and shipping details.
                        </>
                      ) : (
                        <>
                          Dear <strong>{name}</strong>, your partnership request has been received. Our business team will contact you on WhatsApp at <strong>{phone}</strong>.
                        </>
                      )}
                    </p>
                  </div>

                  {type === 'product' && (
                    <div className="p-4 bg-[#1f1b2e] rounded-2xl border border-border-tan/50 text-left space-y-2.5 text-[11px] max-w-sm mx-auto font-medium">
                      <p className="text-white flex justify-between">
                        <span>Order Reference:</span>
                        <span className="font-mono font-bold text-brand-coral">#{leadId.slice(0, 8).toUpperCase()}</span>
                      </p>
                      <p className="text-white flex justify-between">
                        <span>Product Title:</span>
                        <span className="font-mono font-bold text-orange-400 text-right max-w-[200px] truncate">
                          {productTitle}
                        </span>
                      </p>
                      <p className="text-white flex justify-between">
                        <span>Delivery State:</span>
                        <span className="font-mono font-bold text-white">
                          {indianState}
                        </span>
                      </p>
                      <p className="text-white flex justify-between text-xs border-t border-border-tan pt-2 mt-1">
                        <span>Order Status:</span>
                        <span className="font-mono font-bold text-live-green flex items-center">
                          <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                          Order Logged
                        </span>
                      </p>
                    </div>
                  )}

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

