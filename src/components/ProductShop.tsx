import { useRef, useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, getMediaUrl, getStoredToken } from '../services/api';
import {
  Package, Search, ShoppingBag, X, ExternalLink, Sparkles,
  Factory, AlertCircle, Loader2, Tag, ChevronRight,
  CheckCircle2, Clock, Truck, XCircle, MapPin, Phone,
  ClipboardList, ArrowLeft, Upload, MessageCircle, FileText,
  Copy, Check, Share2, TrendingUp, ShieldCheck,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import PaymentMethodPicker from './PaymentMethodPicker';
import { buildWhatsAppLink } from '../utils/whatsapp';
import FullscreenPdfViewer from './FullscreenPdfViewer';
import { formatDate } from '../utils/date';
import { getReferralCode, PENDING_PRODUCT_KEY } from '../lib/publicRoutes';

// ── Helpers ───────────────────────────────────────────────────────────────────
function stockBadge(qty: number) {
  if (qty <= 0) return { label: 'Out of Stock', cls: 'bg-red-500/10 text-red-500 border-red-500/20' };
  if (qty <= 10) return { label: 'Low Stock', cls: 'bg-amber-500/10 text-amber-500 border-amber-500/20' };
  return { label: 'In Stock', cls: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' };
}

const ORDER_STATUS: Record<string, { label: string; icon: any; cls: string }> = {
  pending:    { label: 'Pending Review',  icon: Clock,        cls: 'text-amber-500 bg-amber-500/10 border-amber-500/20' },
  approved:   { label: 'Approved',        icon: CheckCircle2, cls: 'text-blue-500 bg-blue-500/10 border-blue-500/20' },
  dispatched: { label: 'Dispatched',      icon: Truck,        cls: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20' },
  cancelled:  { label: 'Cancelled',       icon: XCircle,      cls: 'text-red-500 bg-red-500/10 border-red-500/20' },
};

function OrderStatusBadge({ status }: { status: string }) {
  const m = ORDER_STATUS[status] ?? ORDER_STATUS.pending;
  const Icon = m.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${m.cls}`}>
      <Icon className="w-2.5 h-2.5" />{m.label}
    </span>
  );
}

function fmtDate(d: string) {
  return formatDate(d);
}

const EMPTY_ADDR = {
  name: '', phone: '', address: '', city: '', state: '', pincode: '', notes: '', quantity: '1',
};

// ── Main Component ────────────────────────────────────────────────────────────
export default function ProductShop() {
  const qc = useQueryClient();
  const isLoggedIn = !!getStoredToken();

  // view state
  const [activeView, setActiveView] = useState<'shop' | 'orders'>('shop');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [detailProduct, setDetailProduct] = useState<any | null>(null);
  const [orderProduct, setOrderProduct] = useState<any | null>(null);
  const [fullscreenPdf, setFullscreenPdf] = useState<{ url: string; title: string } | null>(null);
  const [addr, setAddr] = useState({ ...EMPTY_ADDR });
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [txnId, setTxnId] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // queries
  const { data: products = [], isLoading: loadingProducts } = useQuery<any[]>({
    queryKey: ['cms-products'],
    queryFn: () => api.cms.products.list(),
  });

  const { data: myOrders = [], isLoading: loadingOrders } = useQuery<any[]>({
    queryKey: ['my-orders'],
    queryFn: () => api.orders.myOrders(),
    enabled: isLoggedIn,
  });

  const { data: me, isFetched: meFetched } = useQuery({
    queryKey: ['me-profile-autofill'],
    queryFn: () => api.auth.me(),
    enabled: isLoggedIn,
    staleTime: 300_000,
  });

  const isDistributor = !!(me?.is_distributor || me?.package_id);
  const myReferralCode = me?.referral_code || '';

  // "Buy Now" on the public site lands here after sign-in: open that product's order form.
  // Waits for the profile so name, phone and address are filled in.
  useEffect(() => {
    if (!meFetched || products.length === 0) return;
    let id: string | null = null;
    try {
      id = sessionStorage.getItem(PENDING_PRODUCT_KEY);
      sessionStorage.removeItem(PENDING_PRODUCT_KEY);
    } catch { /* ignore */ }
    const product = id && products.find((p: any) => p.id === id);
    if (!product) return;
    if (Number(product.stock_quantity) > 0) openOrder(product);
    else setDetailProduct(product);
  }, [meFetched, products]);

  function copyReferralLink(productId?: string) {
    if (!myReferralCode) return;
    const base = `${window.location.origin}/products?ref=${encodeURIComponent(myReferralCode)}`;
    const link = productId ? `${base}&product=${productId}` : base;
    navigator.clipboard.writeText(link).catch(() => {});
    setCopiedId(productId || 'store');
    setTimeout(() => setCopiedId(null), 2500);
  }

  function shareOnWhatsApp(product?: any) {
    if (!myReferralCode) return;
    const base = `${window.location.origin}/products?ref=${encodeURIComponent(myReferralCode)}`;
    const link = product ? `${base}&product=${product.id}` : base;
    const text = product
      ? `Hey! Check out ${product.name} on T2Upgrade. Use my link for an exclusive discount: ${link}`
      : `Hey! Explore T2Upgrade Official Store products and get an exclusive discount using my link: ${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  }

  const { data: publicSettings } = useQuery<{ map: Record<string, string> }>({
    queryKey: ['public-settings'],
    queryFn: () => api.platformSettings.getPublic(),
    enabled: !!orderProduct,
    staleTime: 300_000,
  });

  const { data: integrationPublic } = useQuery({
    queryKey: ['integration-settings-public'],
    queryFn: () => api.integrationSettings.getPublic(),
    enabled: !!orderProduct,
    staleTime: 300_000,
  });

  const quantityNum = parseInt(addr.quantity) || 1;
  const { data: pricing, isFetching: pricingLoading } = useQuery({
    queryKey: ['product-pricing', orderProduct?.id, quantityNum, referralCode],
    queryFn: () => api.orders.pricing(orderProduct.id, quantityNum, referralCode.trim() || undefined),
    enabled: !!orderProduct,
  });

  // place order mutation
  const placeMutation = useMutation({
    mutationFn: (payload: any) => api.orders.place(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-orders'] });
      qc.invalidateQueries({ queryKey: ['cms-products'] });
      setOrderSuccess(true);
      setOrderError('');
    },
    onError: (e: any) => setOrderError(e.message || 'Failed to place order'),
  });

  const categories = ['All', ...Array.from(new Set(products.filter(p => p.category).map((p: any) => p.category as string)))];

  const filtered = products.filter((p: any) => {
    const q = search.toLowerCase();
    if (q && !p.name.toLowerCase().includes(q) && !(p.category || '').toLowerCase().includes(q)) return false;
    if (catFilter !== 'All' && p.category !== catFilter) return false;
    return true;
  });

  function a(key: keyof typeof EMPTY_ADDR, val: string) {
    setAddr(prev => ({ ...prev, [key]: val }));
  }

  function openOrder(p: any) {
    setOrderProduct(p);
    // Auto-fill from the logged-in user's profile when available; new users (or fields
    // they never filled in) simply fall back to blank, and everything stays editable.
    setAddr({
      ...EMPTY_ADDR,
      name: me?.full_name || '',
      phone: me?.phone || '',
      address: me?.address || '',
    });
    setOrderSuccess(false);
    setOrderError('');
    const ref = getReferralCode();
    setReferralCode(ref === myReferralCode ? '' : ref); // own code gives no discount
    setTxnId('');
    setScreenshotFile(null);
    setScreenshotUrl('');
    setUploadingScreenshot(false);
    setDetailProduct(null);
  }

  function closeOrder() {
    setOrderProduct(null);
    setOrderSuccess(false);
    setOrderError('');
  }

  async function handleScreenshotChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setScreenshotFile(f);
    setUploadingScreenshot(true);
    setOrderError('');
    try {
      const res = await api.upload.file(f);
      setScreenshotUrl(res.url);
    } catch (err: any) {
      setOrderError('Screenshot upload failed: ' + (err.message || 'Unknown error'));
      setScreenshotFile(null);
    } finally {
      setUploadingScreenshot(false);
    }
  }

  function submitOrder() {
    if (!addr.name.trim())    { setOrderError('Full name is required'); return; }
    if (!addr.phone.trim())   { setOrderError('Phone number is required'); return; }
    if (!addr.address.trim()) { setOrderError('Address is required'); return; }
    if (!addr.city.trim())    { setOrderError('City is required'); return; }
    if (!addr.state.trim())   { setOrderError('State is required'); return; }
    if (!addr.pincode.trim()) { setOrderError('Pincode is required'); return; }
    if (!txnId.trim())        { setOrderError('Please enter your transaction ID'); return; }
    setOrderError('');
    placeMutation.mutate({
      product_id: orderProduct.id,
      quantity: parseInt(addr.quantity) || 1,
      shipping_name: addr.name,
      shipping_phone: addr.phone,
      shipping_address: addr.address,
      shipping_city: addr.city,
      shipping_state: addr.state,
      shipping_pincode: addr.pincode,
      notes: addr.notes || undefined,
      referral_code: referralCode.trim() || undefined,
      payment_transaction_id: txnId.trim(),
      payment_screenshot_url: screenshotUrl || undefined,
    });
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header + tab switcher */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-black text-foreground flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-violet-500" />
            Shop
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">Browse and order T2U products and study materials.</p>
        </div>
        {isLoggedIn && (
          <div className="flex gap-1 bg-muted/20 border border-border rounded-xl p-1">
            {(['shop', 'orders'] as const).map(v => (
              <button key={v} onClick={() => setActiveView(v)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  activeView === v ? 'bg-violet-600 text-white' : 'text-muted-foreground hover:text-foreground'
                }`}>
                {v === 'shop' ? (
                  <span className="flex items-center gap-1.5"><Package className="w-3 h-3" />Browse</span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <ClipboardList className="w-3 h-3" />My Orders
                    {myOrders.filter(o => o.status === 'approved').length > 0 && (
                      <span className="w-4 h-4 bg-blue-500 text-white rounded-full text-[8px] font-mono flex items-center justify-center">
                        {myOrders.filter(o => o.status === 'approved').length}
                      </span>
                    )}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Shop View ──────────────────────────────────────────────────────── */}
      {activeView === 'shop' && (
        <>
          {/* Distributor Commerce & Retail Profit Hub */}
          {isDistributor && (
            <Card className="border border-violet-500/30 bg-gradient-to-r from-violet-950/40 via-purple-950/20 to-slate-900/50 shadow-lg overflow-hidden">
              <CardContent className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center shrink-0 mt-0.5">
                      <ShieldCheck className="w-5 h-5 text-violet-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-violet-400">Distributor Privilege Active</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-bold font-mono">
                          DP Pricing Unlocked
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Buy at <strong>Distributor Price (DP)</strong> for yourself, or share unique referral links with customers to earn the <strong>Retail Profit (Customer Price − DP)</strong> on every sale!
                      </p>
                    </div>
                  </div>

                  {myReferralCode && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        onClick={() => copyReferralLink()}
                        className="h-8.5 text-xs bg-violet-600 hover:bg-violet-700 text-white font-bold gap-1.5"
                      >
                        {copiedId === 'store' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedId === 'store' ? 'Link Copied!' : 'Copy Store Referral Link'}
                      </Button>
                      <Button
                        onClick={() => shareOnWhatsApp()}
                        variant="outline"
                        className="h-8.5 text-xs border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10 font-bold gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Filters */}
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search products…"
                className="pl-9 h-9 text-xs bg-muted/20" />
            </div>
            <div className="flex flex-wrap gap-2">
              {categories.map(c => (
                <button key={c} onClick={() => setCatFilter(c)}
                  className={`px-3 py-1.5 rounded-full text-[10px] font-bold border transition-colors ${
                    catFilter === c
                      ? 'bg-violet-600 border-violet-600 text-white'
                      : 'border-border text-muted-foreground hover:border-violet-500 hover:text-violet-500 bg-muted/10'
                  }`}>
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Product grid */}
          {loadingProducts ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />Loading products…
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <AlertCircle className="w-8 h-8 mx-auto text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">
                {products.length === 0 ? 'No products available yet.' : 'No products match your search.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filtered.map((p: any) => {
                const sb = stockBadge(Number(p.stock_quantity));
                return (
                  <Card key={p.id}
                    className="border border-border bg-card hover:border-violet-500/40 hover:shadow-lg transition-all cursor-pointer group"
                    onClick={() => setDetailProduct(p)}>
                    <div className="relative overflow-hidden rounded-t-xl aspect-square bg-muted/20">
                      {p.image_url ? (
                        <img src={getMediaUrl(p.image_url)} alt={p.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package className="w-12 h-12 text-muted-foreground/20" />
                        </div>
                      )}
                      <span className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[8px] font-bold border ${sb.cls}`}>
                        {sb.label}
                      </span>
                      {p.category && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/50 text-white text-[8px] font-bold">
                          {p.category}
                        </span>
                      )}
                      {p.pdf_url && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFullscreenPdf({ url: p.pdf_url, title: p.name });
                          }}
                          className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-red-600/90 text-white text-[8px] font-bold flex items-center gap-1 hover:bg-red-700 transition-colors shadow-xs"
                          title="View Product PDF Attachment"
                        >
                          <FileText className="w-2.5 h-2.5" /> PDF
                        </button>
                      )}
                    </div>
                    <CardContent className="p-4 space-y-2.5">
                      <h3 className="text-xs font-extrabold text-foreground leading-tight line-clamp-2">{p.name}</h3>
                      <p className="text-[10px] text-muted-foreground line-clamp-2">{p.short_description}</p>
                      
                      {/* Pricing block */}
                      <div className="space-y-1.5 pt-1">
                        {isDistributor && p.distributor_price ? (
                          <div className="space-y-1">
                            <div className="flex items-baseline gap-1.5 flex-wrap">
                              <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono">
                                DP: ₹{Number(p.distributor_price).toLocaleString('en-IN')}
                              </span>
                              <span className="text-[10px] text-muted-foreground line-through font-mono">
                                MRP ₹{Number(p.mrp || p.price).toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[9px] text-muted-foreground">
                              <span>Customer: <strong className="text-foreground font-mono">₹{Number(p.offer_price || p.price).toLocaleString('en-IN')}</strong></span>
                              <span className="text-emerald-500 font-bold font-mono">
                                +₹{Math.max(0, Number(p.offer_price || p.price) - Number(p.distributor_price)).toLocaleString('en-IN')} Profit
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-sm font-black text-foreground font-mono">
                              ₹{Number(p.offer_price || p.price).toLocaleString('en-IN')}
                            </span>
                            {p.mrp && Number(p.mrp) > Number(p.offer_price || p.price) && (
                              <span className="text-[10px] text-muted-foreground line-through font-mono">
                                ₹{Number(p.mrp).toLocaleString('en-IN')}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1 border-t border-border/30">
                          {isDistributor && p.bv > 0 ? (
                            <p className="text-[9px] text-violet-500 font-bold flex items-center gap-0.5">
                              <Sparkles className="w-2.5 h-2.5" />{Number(p.bv).toFixed(0)} BV
                            </p>
                          ) : <span />}

                          {/* Quick Share for Distributors */}
                          {isDistributor && myReferralCode ? (
                            <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => copyReferralLink(p.id)}
                                title="Copy Product Referral Link"
                                className="p-1 rounded bg-muted/40 hover:bg-violet-600 hover:text-white text-muted-foreground transition-colors"
                              >
                                {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => shareOnWhatsApp(p)}
                                title="Share on WhatsApp"
                                className="p-1 rounded bg-muted/40 hover:bg-emerald-600 hover:text-white text-muted-foreground transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-violet-500 transition-colors" />
                          )}
                        </div>
                      </div>
                      <Button
                        disabled={Number(p.stock_quantity) <= 0}
                        onClick={e => { e.stopPropagation(); openOrder(p); }}
                        className="w-full h-8 text-xs bg-violet-600 hover:bg-violet-700 text-white font-bold"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 mr-1.5" />
                        {Number(p.stock_quantity) > 0 ? 'Order Now' : 'Out of Stock'}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ── My Orders View ─────────────────────────────────────────────────── */}
      {activeView === 'orders' && (
        <>
          {loadingOrders ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />Loading your orders…
            </div>
          ) : myOrders.length === 0 ? (
            <div className="py-14 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 mx-auto text-muted-foreground/20" />
              <p className="text-sm text-muted-foreground">You haven't placed any orders yet.</p>
              <Button onClick={() => setActiveView('shop')}
                className="h-8 text-xs bg-violet-600 hover:bg-violet-700 text-white font-bold px-4">
                Browse Products
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {myOrders.map((order: any) => (
                <Card key={order.id} className={`border bg-card ${
                  order.status === 'pending' ? 'border-amber-500/20' :
                  order.status === 'approved' ? 'border-blue-500/20' :
                  order.status === 'dispatched' ? 'border-emerald-500/20' :
                  'border-border'
                }`}>
                  <CardContent className="p-4">
                    <div className="flex gap-3">
                      {order.product?.image_url ? (
                        <img src={getMediaUrl(order.product.image_url)} alt=""
                          className="w-14 h-14 rounded-xl object-cover border border-border shrink-0" />
                      ) : (
                        <div className="w-14 h-14 rounded-xl border border-border bg-muted/20 flex items-center justify-center shrink-0">
                          <Package className="w-5 h-5 text-muted-foreground/30" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-foreground">{order.product?.name}</p>
                            {order.product?.sku && (
                              <p className="text-[9px] text-muted-foreground font-mono">SKU: {order.product.sku}</p>
                            )}
                          </div>
                          <OrderStatusBadge status={order.status} />
                        </div>

                        <div className="flex flex-wrap gap-3 text-[10px] text-muted-foreground">
                          <span>Qty: <strong className="text-foreground">{order.quantity}</strong></span>
                          {order.unit_price != null && (
                            <span>Total: <strong className="text-foreground font-mono">₹{(Number(order.unit_price) * order.quantity).toLocaleString('en-IN')}</strong></span>
                          )}
                          {order.unit_bv > 0 && (
                            <span className="text-violet-500 font-semibold flex items-center gap-0.5">
                              <Sparkles className="w-2.5 h-2.5" />
                              {(Number(order.unit_bv) * order.quantity).toFixed(0)} BV
                            </span>
                          )}
                          <span className="flex items-center gap-0.5">
                            <MapPin className="w-2.5 h-2.5" />{order.shipping_city}, {order.shipping_state}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <p className="text-[9px] text-muted-foreground font-mono">Placed {fmtDate(order.created_at)}</p>
                          {order.dispatched_at && (
                            <p className="text-[9px] text-emerald-500 font-mono flex items-center gap-0.5">
                              <Truck className="w-2.5 h-2.5" />Dispatched {fmtDate(order.dispatched_at)}
                            </p>
                          )}
                        </div>

                        {/* Status messages */}
                        {order.status === 'pending' && (
                          <p className="text-[9px] text-amber-500 bg-amber-500/5 border border-amber-500/15 rounded-lg px-2 py-1">
                            Your order is awaiting admin review. We'll update you once it's approved.
                          </p>
                        )}
                        {order.status === 'approved' && (
                          <p className="text-[9px] text-blue-500 bg-blue-500/5 border border-blue-500/15 rounded-lg px-2 py-1">
                            Order approved! It will be dispatched soon.
                          </p>
                        )}
                        {order.status === 'dispatched' && (
                          <p className="text-[9px] text-emerald-500 bg-emerald-500/5 border border-emerald-500/15 rounded-lg px-2 py-1">
                            Your order has been dispatched and is on its way.
                          </p>
                        )}

                        {/* Admin note (if any) — shown to user as a message */}
                        {order.admin_notes && (
                          <div className="text-[9px] bg-muted/20 border border-border/50 rounded-lg px-2 py-1.5">
                            <span className="font-bold text-foreground">Message from team: </span>
                            <span className="text-muted-foreground">{order.admin_notes}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {/* ── Product Detail Modal ────────────────────────────────────────────── */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200"
          onClick={() => setDetailProduct(null)}>
          <div className="max-w-2xl w-full bg-card border border-border rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
              <h2 className="text-sm font-extrabold text-foreground">{detailProduct.name}</h2>
              <button type="button" title="Close" onClick={() => setDetailProduct(null)}
                className="p-1.5 rounded-lg hover:bg-muted/40 text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              {detailProduct.image_url && (
                <div className="w-full aspect-[16/9] max-h-80 bg-slate-950/20 overflow-hidden flex items-center justify-center p-2 border-b border-border">
                  <img src={getMediaUrl(detailProduct.image_url)} alt={detailProduct.name}
                    className="w-full h-full object-contain rounded-xl" />
                </div>
              )}

              <div className="px-6 py-5 space-y-4">
                {/* Price + BV + stock */}
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <p className="text-[9px] text-muted-foreground font-bold uppercase">
                      {isDistributor && detailProduct.distributor_price ? 'Your DP (Distributor Price)' : 'Offer Price'}
                    </p>
                    <div className="flex items-baseline gap-2">
                      <p className={`text-2xl font-black font-mono ${isDistributor && detailProduct.distributor_price ? 'text-emerald-500' : 'text-foreground'}`}>
                        ₹{Number(isDistributor && detailProduct.distributor_price ? detailProduct.distributor_price : (detailProduct.offer_price || detailProduct.price)).toLocaleString('en-IN')}
                      </p>
                      {detailProduct.mrp && (
                        <span className="text-xs text-muted-foreground line-through font-mono">
                          MRP ₹{Number(detailProduct.mrp).toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                  </div>

                  {isDistributor && detailProduct.distributor_price && (
                    <div className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                      <p className="text-[9px] text-emerald-500 font-bold uppercase">Retail Margin / Unit</p>
                      <p className="text-sm font-black text-emerald-500 font-mono">
                        +₹{Math.max(0, Number(detailProduct.offer_price || detailProduct.price) - Number(detailProduct.distributor_price)).toLocaleString('en-IN')}
                      </p>
                    </div>
                  )}

                  {isDistributor && detailProduct.bv > 0 && (
                    <div className="px-3 py-1.5 bg-violet-500/10 border border-violet-500/20 rounded-xl">
                      <p className="text-[9px] text-violet-500 font-bold uppercase">Business Volume</p>
                      <p className="text-sm font-black text-violet-500 font-mono flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />{Number(detailProduct.bv).toFixed(0)} BV
                      </p>
                    </div>
                  )}
                  {(() => { const sb = stockBadge(Number(detailProduct.stock_quantity));
                    return <span className={`inline-flex px-2 py-1 rounded-full text-[9px] font-bold border ${sb.cls}`}>{sb.label}</span>;
                  })()}
                  {detailProduct.category && (
                    <span className="inline-flex items-center gap-1 text-[9px] text-muted-foreground">
                      <Tag className="w-3 h-3" />{detailProduct.category}
                    </span>
                  )}
                </div>

                {detailProduct.long_description && (
                  <div>
                    <p className="text-[9px] font-bold text-muted-foreground uppercase mb-1.5">About</p>
                    <p className="text-xs text-foreground leading-relaxed">{detailProduct.long_description}</p>
                  </div>
                )}

                {(() => {
                  let features: string[] = [];
                  if (Array.isArray(detailProduct.features)) features = detailProduct.features;
                  else if (typeof detailProduct.features === 'string') {
                    try { features = JSON.parse(detailProduct.features); } catch { features = []; }
                  }
                  if (!features.length) return null;
                  return (
                    <div>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase mb-2">Features</p>
                      <ul className="space-y-1">
                        {features.map((f: string, i: number) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-foreground">
                            <span className="w-1 h-1 rounded-full bg-violet-500 mt-1.5 shrink-0" />{f}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}

                {(detailProduct.manufacturer || detailProduct.material || detailProduct.weight || detailProduct.dimensions) && (
                  <div className="p-3 bg-muted/10 border border-border/50 rounded-xl space-y-2">
                    <p className="text-[9px] font-bold text-muted-foreground uppercase flex items-center gap-1">
                      <Factory className="w-3 h-3" />Manufacturer & Build
                    </p>
                    {[
                      ['Brand', detailProduct.manufacturer],
                      ['Material', detailProduct.material],
                      ['Weight', detailProduct.weight],
                      ['Dimensions', detailProduct.dimensions],
                    ].filter(([, v]) => v).map(([k, v]) => (
                      <div key={k} className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{k}</span>
                        <span className="font-semibold text-foreground text-right max-w-[55%]">{v}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-border/40 flex items-center gap-3 flex-wrap">
              {detailProduct.stock_quantity > 0 ? (
                <Button onClick={() => openOrder(detailProduct)}
                  className="h-9 text-xs bg-violet-600 hover:bg-violet-700 text-white font-bold px-5">
                  <ShoppingBag className="w-3.5 h-3.5 mr-1.5" />Place Order
                </Button>
              ) : (
                <Button disabled className="h-9 text-xs bg-muted text-muted-foreground font-bold px-5 cursor-not-allowed">
                  Out of Stock
                </Button>
              )}
              {detailProduct.pdf_url && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFullscreenPdf({ url: detailProduct.pdf_url, title: detailProduct.name })}
                  className="h-9 text-xs border-red-500/30 text-red-500 hover:bg-red-500/10 font-bold gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" /> View PDF Attachment
                </Button>
              )}
              {detailProduct.buy_url && (
                <a href={detailProduct.buy_url} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" className="h-9 text-xs border-border">
                    <ExternalLink className="w-3.5 h-3.5 mr-1.5" />External Link
                  </Button>
                </a>
              )}
              <Button variant="ghost" onClick={() => setDetailProduct(null)} className="h-9 text-xs ml-auto">Close</Button>
            </div>
          </div>
        </div>
      )}

      {fullscreenPdf && (
        <FullscreenPdfViewer
          pdfUrl={fullscreenPdf.url}
          title={fullscreenPdf.title}
          onClose={() => setFullscreenPdf(null)}
        />
      )}

      {/* ── Order Form Modal ────────────────────────────────────────────────── */}
      {orderProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="max-w-2xl w-full bg-card border border-border rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">

            {/* Header */}
            <div className="flex items-center gap-3 px-6 py-4 border-b border-border/40">
              <button type="button" title="Go back" onClick={closeOrder}
                className="p-1.5 rounded-lg hover:bg-muted/40 text-muted-foreground hover:text-foreground">
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-[9px] text-muted-foreground font-bold uppercase">Place Order</p>
                <h2 className="text-sm font-extrabold text-foreground truncate">{orderProduct.name}</h2>
              </div>
              <button type="button" title="Close" onClick={closeOrder}
                className="p-1.5 rounded-lg hover:bg-muted/40 text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            {orderSuccess ? (
              /* Success state */
              <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                </div>
                <div>
                  <p className="text-base font-extrabold text-foreground">Order Placed!</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Your order request has been sent to the team. We'll review it and get in touch with you shortly.
                  </p>
                </div>
                <div className="p-3 bg-blue-500/5 border border-blue-500/20 rounded-xl text-[10px] text-blue-500 max-w-xs text-left space-y-0.5">
                  <p className="font-bold">What happens next?</p>
                  <p>1. Admin reviews your order request</p>
                  <p>2. You'll receive an update (Approved / Pending)</p>
                  <p>3. Product is manually dispatched & shipped to you</p>
                </div>
                <div className="flex gap-2 mt-2">
                  <Button onClick={() => { closeOrder(); setActiveView('orders'); }}
                    className="h-8 text-xs bg-violet-600 hover:bg-violet-700 text-white font-bold px-4">
                    View My Orders
                  </Button>
                  <Button variant="outline" onClick={closeOrder} className="h-8 text-xs border-border">
                    Continue Shopping
                  </Button>
                </div>
              </div>
            ) : (
              /* Form */
              <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">

                {/* Product summary */}
                <div className="flex gap-3 p-3 bg-muted/10 border border-border/50 rounded-xl">
                  {orderProduct.image_url && (
                    <img src={getMediaUrl(orderProduct.image_url)} alt=""
                      className="w-12 h-12 rounded-lg object-cover border border-border shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{orderProduct.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      {orderProduct.price != null && (
                        <span className="text-xs font-mono font-black text-foreground">₹{Number(orderProduct.price).toLocaleString('en-IN')}</span>
                      )}
                      {isDistributor && orderProduct.bv > 0 && (
                        <span className="text-[9px] text-violet-500 font-bold flex items-center gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" />{Number(orderProduct.bv).toFixed(0)} BV
                        </span>
                      )}
                    </div>
                    <p className="text-[9px] text-muted-foreground mt-0.5">
                      {orderProduct.stock_quantity} unit{orderProduct.stock_quantity !== 1 ? 's' : ''} available
                    </p>
                  </div>
                </div>

                {/* Quantity */}
                <div className="space-y-1.5">
                  <Label className="text-[9px] font-bold text-muted-foreground uppercase">Quantity</Label>
                  <Input type="number" min="1" max={orderProduct.stock_quantity}
                    value={addr.quantity} onChange={e => a('quantity', e.target.value)}
                    className="h-9 text-xs bg-muted/20 font-mono max-w-[120px]" />
                </div>

                {/* Shipping details */}
                <div className="space-y-3">
                  <p className="text-[9px] font-bold text-muted-foreground uppercase flex items-center gap-1">
                    <MapPin className="w-3 h-3" />Shipping Details
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2 space-y-1">
                      <Label className="text-[9px] font-bold text-muted-foreground uppercase">Full Name *</Label>
                      <Input value={addr.name} onChange={e => a('name', e.target.value)}
                        placeholder="Recipient name" className="h-9 text-xs bg-muted/20" />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label className="text-[9px] font-bold text-muted-foreground uppercase flex items-center gap-1">
                        <Phone className="w-2.5 h-2.5" />Phone *
                      </Label>
                      <Input value={addr.phone} onChange={e => a('phone', e.target.value)}
                        placeholder="10-digit mobile number" className="h-9 text-xs bg-muted/20 font-mono" />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label className="text-[9px] font-bold text-muted-foreground uppercase">Address *</Label>
                      <Input value={addr.address} onChange={e => a('address', e.target.value)}
                        placeholder="House / flat, street, area" className="h-9 text-xs bg-muted/20" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] font-bold text-muted-foreground uppercase">City *</Label>
                      <Input value={addr.city} onChange={e => a('city', e.target.value)}
                        placeholder="City" className="h-9 text-xs bg-muted/20" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] font-bold text-muted-foreground uppercase">State *</Label>
                      <Input value={addr.state} onChange={e => a('state', e.target.value)}
                        placeholder="State" className="h-9 text-xs bg-muted/20" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] font-bold text-muted-foreground uppercase">Pincode *</Label>
                      <Input value={addr.pincode} onChange={e => a('pincode', e.target.value)}
                        placeholder="6-digit pincode" className="h-9 text-xs bg-muted/20 font-mono" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] font-bold text-muted-foreground uppercase">Note (optional)</Label>
                      <Input value={addr.notes} onChange={e => a('notes', e.target.value)}
                        placeholder="Landmark, delivery note…" className="h-9 text-xs bg-muted/20" />
                    </div>
                  </div>
                </div>

                {/* Referral code (optional discount + BV to your sponsor) */}
                <div className="space-y-1.5">
                  <Label className="text-[9px] font-bold text-muted-foreground uppercase">Referral ID (optional)</Label>
                  <Input
                    type="text"
                    placeholder="Enter a referral ID"
                    value={referralCode}
                    onChange={e => setReferralCode(e.target.value.toUpperCase())}
                    className="h-9 text-xs bg-muted/20 font-mono uppercase"
                  />
                  {referralCode.trim() && !pricingLoading && pricing && (
                    pricing.referral_valid ? (
                      <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                        Referral ID applied{pricing.discount_amount > 0 ? ` — ₹${pricing.discount_amount.toLocaleString('en-IN')} discount` : ''}
                      </p>
                    ) : (
                      <p className="text-[10px] text-red-600 dark:text-red-400 font-semibold">Invalid referral ID</p>
                    )
                  )}
                </div>

                {/* Price summary */}
                {(orderProduct.price != null || pricing?.unit_price != null) && (
                  <div className="p-3 bg-muted/10 border border-border/50 rounded-xl space-y-1.5 text-xs">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Unit price</span>
                      <span className="font-mono">
                        ₹{(pricing?.unit_price ?? Number(orderProduct.offer_price || orderProduct.price)).toLocaleString('en-IN')}
                        {pricing?.distributor_price_applied && (
                          <span className="ml-1 text-[9px] text-emerald-500 font-bold font-sans">(DP Applied)</span>
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Quantity</span>
                      <span className="font-mono">×{quantityNum}</span>
                    </div>
                    {pricing && pricing.discount_amount > 0 && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                        <span>Referral discount</span>
                        <span className="font-mono">−₹{pricing.discount_amount.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-black text-foreground border-t border-border/40 pt-1.5">
                      <span>Total</span>
                      <span className="font-mono">₹{(pricing?.final_price ?? (pricing?.unit_price ?? Number(orderProduct.offer_price || orderProduct.price)) * quantityNum).toLocaleString('en-IN')}</span>
                    </div>
                    {isDistributor && orderProduct.bv > 0 && (
                      <div className="flex justify-between text-violet-500 font-semibold text-[10px]">
                        <span className="flex items-center gap-1"><Sparkles className="w-2.5 h-2.5" />BV you'll earn</span>
                        <span className="font-mono">{(pricing?.bv_amount ?? Number(orderProduct.bv) * quantityNum).toFixed(0)} BV</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Payment method(s) */}
                <PaymentMethodPicker settingsMap={publicSettings?.map} />

                {/* Chat on WhatsApp — send screenshot + payment details directly to support */}
                {integrationPublic?.support_whatsapp_number && (
                  <a
                    href={buildWhatsAppLink(
                      integrationPublic.support_whatsapp_number,
                      `Hi, I've made a payment for the order of "${orderProduct.name}" (₹${Number(pricing?.final_price ?? Number(orderProduct.price) * quantityNum).toLocaleString('en-IN')}). Sharing my payment screenshot and details here.${txnId.trim() ? ` Transaction ID: ${txnId.trim()}` : ''}`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 h-10 rounded-xl border-2 border-dashed border-emerald-300 dark:border-emerald-700 text-emerald-600 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-900/10 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Chat on WhatsApp — Send Screenshot & Details
                  </a>
                )}

                {/* Transaction ID */}
                <div className="space-y-1.5">
                  <Label className="text-[9px] font-bold text-muted-foreground uppercase">
                    Transaction ID <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    type="text"
                    placeholder="Enter UPI transaction / reference ID"
                    value={txnId}
                    onChange={e => setTxnId(e.target.value)}
                    className="h-9 text-xs bg-muted/20 font-mono"
                  />
                </div>

                {/* Screenshot upload */}
                <div className="space-y-1.5">
                  <Label className="text-[9px] font-bold text-muted-foreground uppercase">Payment Screenshot (optional)</Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    title="Upload payment screenshot"
                    className="hidden"
                    onChange={handleScreenshotChange}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingScreenshot}
                    className={`w-full flex items-center justify-center gap-2 h-20 rounded-xl border-2 border-dashed text-xs font-semibold transition-colors ${
                      screenshotFile
                        ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-900/10 text-emerald-700 dark:text-emerald-400'
                        : 'border-border text-muted-foreground hover:border-primary/50 hover:bg-muted/20'
                    }`}
                  >
                    {uploadingScreenshot ? (
                      <><Loader2 className="w-4 h-4 animate-spin" />Uploading…</>
                    ) : screenshotFile ? (
                      <><CheckCircle2 className="w-4 h-4" />{screenshotFile.name}</>
                    ) : (
                      <><Upload className="w-4 h-4" />Click to upload screenshot</>
                    )}
                  </button>
                </div>

                <div className="text-[9px] text-muted-foreground bg-muted/10 border border-border/40 rounded-xl p-3">
                  <p className="font-bold text-foreground mb-0.5">How this works</p>
                  <p>Transfer the amount via UPI, then submit your transaction ID as proof of payment. The T2U team will review and manually dispatch the product to your shipping address.</p>
                </div>
              </div>
            )}

            {/* Footer */}
            {!orderSuccess && (
              <div className="px-6 py-4 border-t border-border/40 space-y-2">
                {orderError && (
                  <p className="text-xs text-red-500 font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />{orderError}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button disabled={placeMutation.isPending} onClick={submitOrder}
                    className="h-9 text-xs bg-violet-600 hover:bg-violet-700 text-white font-bold px-5 flex-1">
                    {placeMutation.isPending
                      ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />Placing Order…</>
                      : <><ShoppingBag className="w-3.5 h-3.5 mr-1.5" />Confirm Order Request</>
                    }
                  </Button>
                  <Button variant="outline" onClick={closeOrder} className="h-9 text-xs border-border">Cancel</Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
