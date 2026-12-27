import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useEmployeePermission } from '../../hooks/useEmployeePermission';
import { exportCsv } from '../../utils/exportCsv';
import { openPrintableDocument } from '../../utils/printDocument';
import { buildInvoiceHtml } from '../../utils/invoiceDocument';
import { formatDate, formatDateTime } from '../../utils/date';
import {
  Receipt, Loader2, ChevronDown, ChevronUp, FileText,
  CheckCircle2, XCircle, RefreshCw, Filter, Download, FileDown, Eye,
  RotateCcw, DollarSign, Plus,
} from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';
import CreateInvoiceModal from './CreateInvoiceModal';
import { useFilterParams } from '../../hooks/useFilterParams';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PaginationFooter } from '@/components/ui/pagination-footer';

const PAGE_LIMIT = 20;

const TYPE_TABS = ['all', 'purchase', 'withdrawal'] as const;
type TypeFilter = typeof TYPE_TABS[number];

const STATUS_OPTIONS = ['pending', 'paid', 'cancelled', 'refunded'] as const;
const WORKFLOW_STAGES = ['created', 'processing', 'completed', 'on_hold', 'disputed'] as const;

const DEFAULT_INVOICE_FILTERS = {
  type: 'all',
  status: '',
  from: '',
  to: '',
  min_amount: '',
  max_amount: '',
  payment_method: '',
  search: '',
  page: 1,
};

const STATUS_STYLE: Record<string, string> = {
  pending:   'bg-amber-500/10 border-amber-500/30 text-amber-600',
  paid:      'bg-emerald-500/10 border-emerald-500/30 text-emerald-600',
  cancelled: 'bg-rose-500/10 border-rose-500/30 text-rose-500',
  refunded:  'bg-blue-500/10 border-blue-500/30 text-blue-600',
};

const TYPE_STYLE: Record<string, string> = {
  purchase:   'bg-violet-500/10 border-violet-500/30 text-violet-600',
  withdrawal: 'bg-amber-500/10 border-amber-500/30 text-amber-600',
};

function fmt(v: number | null | undefined) {
  if (v == null) return '—';
  return `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function AdminInvoices() {
  const perm = useEmployeePermission('admin-invoices');
  const qc = useQueryClient();

  const { params: filterParams, setFilterParams, resetFilterParams } = useFilterParams(DEFAULT_INVOICE_FILTERS);

  const [typeFilter, setTypeFilter] = useState<TypeFilter>((filterParams.type as TypeFilter) || 'all');
  const [statusFilter, setStatusFilter] = useState(filterParams.status || '');
  const [dateFrom, setDateFrom] = useState(filterParams.from || '');
  const [dateTo, setDateTo] = useState(filterParams.to || '');
  const [minAmount, setMinAmount] = useState(filterParams.min_amount || '');
  const [maxAmount, setMaxAmount] = useState(filterParams.max_amount || '');
  const [paymentMethod, setPaymentMethod] = useState(filterParams.payment_method || '');
  const [searchInput, setSearchInput] = useState(filterParams.search || '');
  const [page, setPage] = useState(Number(filterParams.page) || 1);

  const debouncedSearch = useDebounce(searchInput, 300);

  const updateFilters = (newValues: Partial<typeof DEFAULT_INVOICE_FILTERS>) => {
    setFilterParams((prev) => ({
      ...prev,
      ...newValues,
    }));
  };

  const handleResetFilters = () => {
    setTypeFilter('all');
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setMinAmount('');
    setMaxAmount('');
    setPaymentMethod('');
    setSearchInput('');
    setPage(1);
    resetFilterParams();
  };

  const [openId, setOpenId] = useState<string | null>(null);
  const [statusInputs, setStatusInputs] = useState<Record<string, string>>({});
  const [stageInputs, setStageInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const { data, isLoading, refetch } = useQuery<{ invoices: any[]; total: number; totals: any }>({
    queryKey: ['admin-invoices', typeFilter, statusFilter, dateFrom, dateTo, minAmount, maxAmount, paymentMethod, debouncedSearch, page],
    queryFn: () => api.invoices.adminList({
      type:   typeFilter !== 'all' ? typeFilter : undefined,
      status: statusFilter || undefined,
      from:   dateFrom || undefined,
      to:     dateTo   || undefined,
      min_amount: minAmount ? Number(minAmount) : undefined,
      max_amount: maxAmount ? Number(maxAmount) : undefined,
      payment_method: paymentMethod || undefined,
      search: debouncedSearch || undefined,
      page,
      limit: PAGE_LIMIT,
    }),
    staleTime: 30_000,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status, workflow_stage, admin_note }: any) =>
      api.invoices.update(id, { status, workflow_stage, admin_note }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-invoices'] }); setOpenId(null); },
  });

  const invoices = (data?.invoices ?? []).filter(inv => {
    if (!debouncedSearch.trim()) return true;
    const s = debouncedSearch.toLowerCase();
    return (
      inv.invoice_number?.toLowerCase().includes(s) ||
      inv.user?.full_name?.toLowerCase().includes(s) ||
      inv.user?.email?.toLowerCase().includes(s) ||
      inv.description?.toLowerCase().includes(s)
    );
  });

  const totals = data?.totals ?? {};

  const handleExportCsv = () => {
    exportCsv(
      `t2u-invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Invoice #', 'Type', 'Status', 'Customer', 'Email', 'Description', 'Subtotal', 'GST Rate', 'GST Amount', 'TDS Rate', 'TDS Amount', 'Admin Charge', 'Total', 'Date'],
      invoices.map((inv: any) => [
        inv.invoice_number, inv.type, inv.status, inv.user?.full_name ?? '', inv.user?.email ?? '',
        inv.description ?? '', Number(inv.subtotal ?? 0), inv.gst_rate ?? '', inv.gst_amount ?? '',
        inv.tds_rate ?? '', inv.tds_amount ?? '', inv.admin_charge ?? '', Number(inv.total_amount ?? 0),
        formatDate(inv.created_at),
      ])
    );
  };

  const handleViewInvoice = (inv: any) => {
    openPrintableDocument(buildInvoiceHtml(inv, { name: inv.user?.full_name ?? 'Customer', email: inv.user?.email }));
  };

  const handleDownloadInvoice = async (inv: any) => {
    setDownloadingId(inv.id);
    try {
      // Lazy-loaded — jsPDF + html2canvas are heavy and only needed when someone actually
      // downloads a PDF, not on every page load.
      const { downloadHtmlAsPdf } = await import('../../utils/downloadPdf');
      const html = buildInvoiceHtml(inv, { name: inv.user?.full_name ?? 'Customer', email: inv.user?.email });
      await downloadHtmlAsPdf(html, `${inv.invoice_number}.pdf`);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {showCreateModal && <CreateInvoiceModal onClose={() => setShowCreateModal(false)} />}
      {/* Header */}
      <div className="border-b border-border/40 pb-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-black text-foreground uppercase tracking-tight flex items-center gap-2">
            <Receipt className="w-5 h-5 text-violet-500" /> Invoice Management
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">View, manage, and update workflow for all platform invoices.</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {perm.create && (
            <Button
              type="button"
              size="sm"
              onClick={() => setShowCreateModal(true)}
              className="h-8 bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Create Invoice
            </Button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={invoices.length === 0}
            className="flex items-center gap-1.5 text-[11px] font-bold text-violet-600 hover:text-violet-700 transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            <FileDown className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button type="button" onClick={() => refetch()} className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors">
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>
      </div>

      {/* Summary totals */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total', value: fmt(totals.total_amount), color: 'text-foreground' },
          { label: 'GST Collected', value: fmt(totals.gst_amount), color: 'text-emerald-500' },
          { label: 'TDS Deducted', value: fmt(totals.tds_amount), color: 'text-rose-500' },
          { label: 'Admin Charges', value: fmt(totals.admin_charge), color: 'text-amber-500' },
        ].map(s => (
          <Card key={s.label} className="border border-border bg-card">
            <CardContent className="p-3 text-center">
              <p className={`text-lg font-black font-mono ${s.color}`}>{s.value}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-bold mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2.5 items-center bg-muted/10 p-3 rounded-xl border border-border">
        <div className="flex gap-1 bg-muted/40 rounded-xl p-1">
          {TYPE_TABS.map(t => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTypeFilter(t);
                setPage(1);
                updateFilters({ type: t, page: 1 });
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all capitalize ${typeFilter === t ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {t === 'all' ? 'All' : t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        <select
          title="Payment Status"
          value={statusFilter}
          onChange={e => {
            const val = e.target.value;
            setStatusFilter(val);
            setPage(1);
            updateFilters({ status: val, page: 1 });
          }}
          className="h-8 text-xs border border-border rounded-lg bg-muted/20 px-2.5 text-foreground font-semibold"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
        </select>

        {/* Date Range */}
        <div className="flex items-center gap-1.5 bg-muted/20 border border-border rounded-lg px-2 h-8 text-xs">
          <Filter className="w-3 h-3 text-muted-foreground shrink-0" />
          <Input
            type="date"
            title="Date From"
            value={dateFrom}
            onChange={e => {
              const val = e.target.value;
              setDateFrom(val);
              setPage(1);
              updateFilters({ from: val, page: 1 });
            }}
            className="h-6 text-xs w-32 border-0 bg-transparent p-0"
          />
          <span className="text-muted-foreground text-xs">–</span>
          <Input
            type="date"
            title="Date To"
            value={dateTo}
            onChange={e => {
              const val = e.target.value;
              setDateTo(val);
              setPage(1);
              updateFilters({ to: val, page: 1 });
            }}
            className="h-6 text-xs w-32 border-0 bg-transparent p-0"
          />
        </div>

        {/* Amount Range */}
        <div className="flex items-center gap-1 bg-muted/20 border border-border rounded-lg px-2 h-8 text-xs">
          <DollarSign className="w-3 h-3 text-muted-foreground shrink-0" />
          <Input
            type="number"
            placeholder="Min ₹"
            value={minAmount}
            onChange={e => {
              const val = e.target.value;
              setMinAmount(val);
              setPage(1);
              updateFilters({ min_amount: val, page: 1 });
            }}
            className="h-6 text-xs w-20 border-0 bg-transparent p-0"
          />
          <span className="text-muted-foreground text-xs">–</span>
          <Input
            type="number"
            placeholder="Max ₹"
            value={maxAmount}
            onChange={e => {
              const val = e.target.value;
              setMaxAmount(val);
              setPage(1);
              updateFilters({ max_amount: val, page: 1 });
            }}
            className="h-6 text-xs w-20 border-0 bg-transparent p-0"
          />
        </div>

        {/* Gateway / Payment Method */}
        <select
          title="Payment Method"
          value={paymentMethod}
          onChange={e => {
            const val = e.target.value;
            setPaymentMethod(val);
            setPage(1);
            updateFilters({ payment_method: val, page: 1 });
          }}
          className="h-8 text-xs border border-border rounded-lg bg-muted/20 px-2.5 text-foreground font-semibold"
        >
          <option value="">All Payment Methods</option>
          <option value="upi">UPI / QR</option>
          <option value="netbanking">Net Banking</option>
          <option value="card">Debit/Credit Card</option>
          <option value="wallet">Wallet Balance</option>
          <option value="manual">Manual Verification</option>
        </select>

        {/* Search */}
        <div className="flex-1 min-w-[180px]">
          <Input
            value={searchInput}
            onChange={e => {
              const val = e.target.value;
              setSearchInput(val);
              setPage(1);
              updateFilters({ search: val, page: 1 });
            }}
            placeholder="Search number, name, email..."
            className="h-8 text-xs bg-muted/20"
          />
        </div>

        {/* Reset Filters */}
        {(typeFilter !== 'all' || statusFilter || dateFrom || dateTo || minAmount || maxAmount || paymentMethod || searchInput) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetFilters}
            className="h-8 text-[11px] font-semibold text-muted-foreground hover:text-foreground gap-1 px-2.5"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </Button>
        )}
      </div>

      {/* Invoice list */}
      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : invoices.length === 0 ? (
        <div className="text-center py-16 px-4 border border-border rounded-2xl bg-card">
          <FileText className="w-10 h-10 mx-auto mb-2 text-muted-foreground/30" />
          <p className="text-sm font-bold text-foreground">No invoices found matching your filters</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            Try adjusting your search query, status, date interval, amount range, or payment method.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetFilters}
            className="mt-4 text-xs font-semibold h-8"
          >
            Reset All Filters
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {invoices.map((inv: any) => {
            const isOpen = openId === inv.id;
            const curStatus = statusInputs[inv.id] ?? inv.status;
            const curStage  = stageInputs[inv.id]  ?? inv.workflow_stage ?? 'created';
            const curNote   = noteInputs[inv.id]   ?? inv.admin_note ?? '';

            return (
              <Card key={inv.id} className="border border-border bg-card">
                <CardContent className="p-4 space-y-3">
                  {/* Summary row */}
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-foreground text-sm font-mono">{inv.invoice_number}</p>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border capitalize ${TYPE_STYLE[inv.type] ?? ''}`}>
                          {inv.type}
                        </span>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLE[inv.status] ?? ''}`}>
                          {inv.status}
                        </span>
                        {inv.workflow_stage && (
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border border-border bg-muted/40 text-muted-foreground">
                            {inv.workflow_stage}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {inv.user?.full_name} · {inv.user?.email}
                      </p>
                      {inv.description && (
                        <p className="text-[10px] text-muted-foreground">{inv.description}</p>
                      )}
                      <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                        {formatDateTime(inv.created_at)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base font-black font-mono text-foreground">{fmt(inv.total_amount)}</p>
                      <p className="text-[10px] text-muted-foreground">Total</p>
                    </div>
                    <button
                      type="button"
                      title="View invoice"
                      onClick={() => handleViewInvoice(inv)}
                      className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-violet-600 shrink-0"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Download PDF"
                      disabled={downloadingId === inv.id}
                      onClick={() => handleDownloadInvoice(inv)}
                      className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-violet-600 shrink-0 disabled:opacity-50"
                    >
                      {downloadingId === inv.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      title={isOpen ? 'Collapse' : 'Expand'}
                      onClick={() => setOpenId(isOpen ? null : inv.id)}
                      className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground shrink-0"
                    >
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Expanded admin controls */}
                  {isOpen && (
                    <div className="border-t border-border/60 pt-3 space-y-4">
                      {/* Breakdown */}
                      <div className="bg-muted/10 border border-border/50 rounded-xl p-4 space-y-2 text-xs font-mono">
                        {Array.isArray(inv.items) && inv.items.length > 0 && (
                          <div className="mb-3 overflow-x-auto border-b border-border/60 pb-2">
                            <table className="w-full text-[11px]">
                              <thead>
                                <tr className="text-muted-foreground uppercase text-[9px] border-b border-border/40">
                                  <th className="text-left py-1 pr-2 font-bold">Item</th>
                                  <th className="text-right py-1 px-2 font-bold">Qty</th>
                                  <th className="text-right py-1 px-2 font-bold">Unit</th>
                                  <th className="text-right py-1 px-2 font-bold">GST</th>
                                  <th className="text-right py-1 pl-2 font-bold">Amount</th>
                                </tr>
                              </thead>
                              <tbody>
                                {inv.items.map((it: any, idx: number) => (
                                  <tr key={idx} className="border-b border-border/20 last:border-0">
                                    <td className="py-1.5 pr-2 font-sans text-foreground">{it.name}</td>
                                    <td className="py-1.5 px-2 text-right">{it.quantity}</td>
                                    <td className="py-1.5 px-2 text-right">{fmt(it.unit_price)}</td>
                                    <td className="py-1.5 px-2 text-right">{it.gst_rate ? `${Number(it.gst_rate)}%` : '—'}</td>
                                    <td className="py-1.5 pl-2 text-right font-bold">{fmt(it.line_total)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        <div className="flex justify-between"><span className="text-muted-foreground">{inv.type === 'purchase' && ((inv.gst_rate != null && Number(inv.gst_rate) > 0) || (inv.gst_amount != null && Number(inv.gst_amount) > 0)) ? 'Taxable Value (Excl. GST)' : 'Subtotal'}</span><span className="font-bold">{fmt(inv.subtotal)}</span></div>
                        {(inv.gst_rate != null || (inv.gst_amount != null && Number(inv.gst_amount) > 0)) && (
                          <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                            <span>{inv.gst_rate != null ? `GST (${Number(inv.gst_rate)}%)` : 'GST'}{inv.gst_category ? ` · ${inv.gst_category}` : ''}{inv.type === 'purchase' && (Number(inv.gst_rate) > 0 || Number(inv.gst_amount) > 0) ? ' (Included)' : ''}</span>
                            <span className="font-bold">{inv.type === 'purchase' && (Number(inv.gst_rate) > 0 || Number(inv.gst_amount) > 0) ? '' : '+ '}{fmt(inv.gst_amount)}</span>
                          </div>
                        )}
                        {inv.tds_rate != null && (
                          <div className="flex justify-between text-rose-500">
                            <span>TDS ({Number(inv.tds_rate)}%)</span>
                            <span className="font-bold">− {fmt(inv.tds_amount)}</span>
                          </div>
                        )}
                        {inv.admin_charge != null && Number(inv.admin_charge) > 0 && (
                          <div className="flex justify-between text-amber-500">
                            <span>Admin Charges</span>
                            <span className="font-bold">{inv.type === 'purchase' ? '+' : '−'} {fmt(inv.admin_charge)}</span>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-border/60 pt-2 font-black text-sm">
                          <span>Total</span><span>{fmt(inv.total_amount)}</span>
                        </div>
                      </div>

                      {/* Status & workflow controls */}
                      {perm.edit && (
                        <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-[9px] font-bold text-muted-foreground uppercase">Payment Status</Label>
                            <div className="flex flex-wrap gap-1.5">
                              {STATUS_OPTIONS.map(s => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => setStatusInputs(p => ({ ...p, [inv.id]: s }))}
                                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all capitalize ${curStatus === s ? (STATUS_STYLE[s] ?? 'bg-muted border-border') : 'border-border text-muted-foreground hover:border-foreground/30'}`}
                                >
                                  {s}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-[9px] font-bold text-muted-foreground uppercase">Workflow Stage</Label>
                            <select
                              value={curStage}
                              onChange={e => setStageInputs(p => ({ ...p, [inv.id]: e.target.value }))}
                              className="w-full h-9 text-xs border border-border rounded-lg bg-muted/20 px-2 text-foreground"
                            >
                              {WORKFLOW_STAGES.map(st => (
                                <option key={st} value={st}>{st.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}</option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-[9px] font-bold text-muted-foreground uppercase">Admin Note</Label>
                            <Input
                              value={curNote}
                              onChange={e => setNoteInputs(p => ({ ...p, [inv.id]: e.target.value }))}
                              placeholder="Note visible to user…"
                              className="h-9 text-xs"
                            />
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={updateMutation.isPending}
                            onClick={() => updateMutation.mutate({ id: inv.id, status: curStatus, workflow_stage: curStage, admin_note: curNote })}
                            className="h-8 text-xs bg-violet-600 hover:bg-violet-700 text-white"
                          >
                            {updateMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <CheckCircle2 className="w-3 h-3 mr-1" />}
                            Save Changes
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setOpenId(null)} className="h-8 text-xs">
                            <XCircle className="w-3 h-3 mr-1" />Cancel
                          </Button>
                        </div>
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {!isLoading && invoices.length > 0 && (
        <Card className="border border-border bg-card empty:hidden">
          <PaginationFooter page={page} totalPages={Math.ceil((data?.total ?? 0) / PAGE_LIMIT)} total={data?.total ?? 0} onPageChange={setPage} label="invoices" />
        </Card>
      )}
    </div>
  );
}
