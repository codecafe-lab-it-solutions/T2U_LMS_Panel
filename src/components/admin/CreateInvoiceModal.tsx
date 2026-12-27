import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { X, Plus, Trash2, Loader2, Receipt } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface DraftLineItem {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: string;
  gst_rate: string;
  gst_category: string;
}

const emptyLine = (): DraftLineItem => ({
  product_id: '',
  name: '',
  quantity: 1,
  unit_price: '',
  gst_rate: '0',
  gst_category: '',
});

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function fmt(v: number) {
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function CreateInvoiceModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [userId, setUserId] = useState('');
  const [description, setDescription] = useState('');
  const [adminCharge, setAdminCharge] = useState('');
  const [items, setItems] = useState<DraftLineItem[]>([emptyLine()]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const { data: usersData, isLoading: loadingUsers } = useQuery<{ users: any[]; total: number }>({
    queryKey: ['invoice-modal-users'],
    queryFn: () => api.users.list({ limit: 200 }),
    staleTime: 60_000,
  });

  const { data: products = [], isLoading: loadingProducts } = useQuery<any[]>({
    queryKey: ['invoice-modal-products'],
    queryFn: () => api.cms.products.list(),
    staleTime: 60_000,
  });

  const users = usersData?.users ?? [];

  const updateItem = (idx: number, patch: Partial<DraftLineItem>) => {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const selectProduct = (idx: number, productId: string) => {
    if (!productId) {
      updateItem(idx, { product_id: '' });
      return;
    }
    const p = products.find((x: any) => x.id === productId);
    if (!p) return;
    const price = p.offer_price ?? p.price ?? p.mrp ?? 0;
    const gstRate = p.gst_category?.gst_rate != null ? String(Number(p.gst_category.gst_rate)) : '0';
    const gstCat = p.gst_category?.name ?? '';
    updateItem(idx, {
      product_id: p.id,
      name: p.name,
      unit_price: String(Number(price)),
      gst_rate: gstRate,
      gst_category: gstCat,
    });
  };

  // Live GST-inclusive preview
  const preview = items.reduce(
    (acc, it) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const price = Number(it.unit_price) || 0;
      const rate = Number(it.gst_rate) || 0;
      const lineTotal = round2(price * qty);
      const taxable = rate > 0 ? round2(lineTotal / (1 + rate / 100)) : lineTotal;
      const gst = round2(lineTotal - taxable);
      return {
        taxable: round2(acc.taxable + taxable),
        gst: round2(acc.gst + gst),
        gross: round2(acc.gross + lineTotal),
      };
    },
    { taxable: 0, gst: 0, gross: 0 },
  );
  const adminChNum = Number(adminCharge) || 0;
  const grandTotal = round2(preview.gross + adminChNum);

  const createMutation = useMutation({
    mutationFn: () =>
      api.invoices.create({
        user_id: userId,
        type: 'purchase',
        description: description.trim() || undefined,
        admin_charge: adminChNum > 0 ? adminChNum : undefined,
        items: items.map(it => ({
          product_id: it.product_id || null,
          name: it.name.trim(),
          quantity: Math.max(1, Number(it.quantity) || 1),
          unit_price: Number(it.unit_price) || 0,
          gst_rate: Number(it.gst_rate) || 0,
          gst_category: it.gst_category.trim() || null,
        })),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-invoices'] });
      onClose();
    },
    onError: (err: any) => {
      setError(err?.message || 'Failed to create invoice');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!userId) {
      setError('Please select a customer.');
      return;
    }
    const invalidIdx = items.findIndex(it => !it.name.trim() || it.unit_price === '' || Number(it.unit_price) < 0);
    if (invalidIdx !== -1) {
      setError(`Please enter a valid item name and unit price for row #${invalidIdx + 1}.`);
      return;
    }
    createMutation.mutate();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-invoice-title"
    >
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-violet-500" />
            <div>
              <h3 id="create-invoice-title" className="text-lg font-black text-foreground">Create Multi-Product Invoice</h3>
              <p className="text-sm text-muted-foreground">Combine multiple products into one GST-inclusive invoice.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Customer & description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="inv-customer" className="text-[10px] font-bold uppercase text-muted-foreground">Customer *</Label>
              <select
                id="inv-customer"
                name="customer"
                value={userId}
                onChange={e => setUserId(e.target.value)}
                className="w-full h-10 text-sm rounded-lg border border-border bg-background px-3 text-foreground"
                required
              >
                <option value="">{loadingUsers ? 'Loading customers...' : 'Select a customer'}</option>
                {users.map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-desc" className="text-[10px] font-bold uppercase text-muted-foreground">Invoice Description (Optional)</Label>
              <Input
                id="inv-desc"
                name="description"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Auto-filled from item names if left blank"
                className="h-10 text-sm"
              />
            </div>
          </div>

          {/* Line items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] font-bold uppercase text-muted-foreground">Products / Line Items *</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs font-bold gap-1"
                onClick={() => setItems(prev => [...prev, emptyLine()])}
              >
                <Plus className="w-3 h-3" /> Add Item
              </Button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-border bg-muted/15 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-border/40 pb-1.5 sm:hidden">
                    <span className="text-xs font-bold uppercase text-muted-foreground">Item #{idx + 1}</span>
                    <button
                      type="button"
                      disabled={items.length === 1}
                      onClick={() => setItems(prev => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 transition-colors"
                      aria-label={`Remove item ${idx + 1}`}
                      title="Remove item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-5 space-y-1">
                      <label htmlFor={`pick-product-${idx}`} className="text-[10px] font-bold uppercase text-muted-foreground">Pick Product (optional)</label>
                      <select
                        id={`pick-product-${idx}`}
                        name={`pick_product_${idx}`}
                        value={item.product_id}
                        onChange={e => selectProduct(idx, e.target.value)}
                        className="w-full h-10 text-sm rounded-lg border border-border bg-background px-2.5 text-foreground"
                      >
                        <option value="">{loadingProducts ? 'Loading...' : 'Custom item / select product'}</option>
                        {products.map((p: any) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — ₹{Number(p.offer_price ?? p.price ?? p.mrp ?? 0)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-6 space-y-1">
                      <label htmlFor={`item-name-${idx}`} className="text-[10px] font-bold uppercase text-muted-foreground">Item Name *</label>
                      <Input
                        id={`item-name-${idx}`}
                        name={`item_name_${idx}`}
                        value={item.name}
                        onChange={e => updateItem(idx, { name: e.target.value })}
                        placeholder="Product or service name"
                        className="h-10 text-sm"
                        required
                      />
                    </div>
                    <div className="hidden sm:flex sm:col-span-1 justify-end">
                      <button
                        type="button"
                        disabled={items.length === 1}
                        onClick={() => setItems(prev => prev.filter((_, i) => i !== idx))}
                        className="p-2 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 transition-colors"
                        aria-label={`Remove item ${idx + 1}`}
                        title="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-2 space-y-1">
                      <label htmlFor={`item-qty-${idx}`} className="text-[10px] font-bold uppercase text-muted-foreground">Qty</label>
                      <Input
                        id={`item-qty-${idx}`}
                        name={`item_qty_${idx}`}
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={e => updateItem(idx, { quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                        className="h-10 text-sm font-mono"
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <label htmlFor={`item-price-${idx}`} className="text-[10px] font-bold uppercase text-muted-foreground whitespace-nowrap">
                        <span className="sm:hidden">Price (Incl.)</span>
                        <span className="hidden sm:inline">Unit Price (Incl. GST)</span>
                      </label>
                      <Input
                        id={`item-price-${idx}`}
                        name={`item_price_${idx}`}
                        type="number"
                        step="0.01"
                        min={0}
                        value={item.unit_price}
                        onChange={e => updateItem(idx, { unit_price: e.target.value })}
                        placeholder="0.00"
                        className="h-10 text-sm font-mono"
                        required
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <label htmlFor={`item-gst-${idx}`} className="text-[10px] font-bold uppercase text-muted-foreground">GST %</label>
                      <select
                        id={`item-gst-${idx}`}
                        name={`item_gst_${idx}`}
                        value={item.gst_rate}
                        onChange={e => updateItem(idx, { gst_rate: e.target.value })}
                        className="w-full h-10 text-sm font-mono rounded-lg border border-border bg-background px-2.5 text-foreground"
                      >
                        <option value="0">0%</option>
                        <option value="5">5%</option>
                        <option value="12">12%</option>
                        <option value="18">18%</option>
                        <option value="28">28%</option>
                      </select>
                    </div>
                    <div className="col-span-3 sm:col-span-4 text-right font-mono text-xs pt-1 sm:pt-0">
                      <span className="text-[10px] uppercase text-muted-foreground block">Line Total</span>
                      <span className="font-bold text-foreground">
                        {fmt(round2((Number(item.unit_price) || 0) * (Number(item.quantity) || 1)))}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Admin charge + Live GST-inclusive summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
            <div className="space-y-1.5">
              <Label htmlFor="inv-admin-charge" className="text-[10px] font-bold uppercase text-muted-foreground">Admin / Shipping Charge (Optional)</Label>
              <Input
                id="inv-admin-charge"
                name="admin_charge"
                type="number"
                step="0.01"
                min={0}
                value={adminCharge}
                onChange={e => setAdminCharge(e.target.value)}
                placeholder="0.00"
                className="h-10 text-sm font-mono"
              />
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between text-muted-foreground">
                <span>Taxable Value (Excl. GST)</span>
                <span className="font-bold text-foreground">{fmt(preview.taxable)}</span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>GST (Included)</span>
                <span className="font-bold">{fmt(preview.gst)}</span>
              </div>
              {adminChNum > 0 && (
                <div className="flex justify-between text-amber-500">
                  <span>Admin / Shipping</span>
                  <span className="font-bold">+ {fmt(adminChNum)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-1.5 text-sm font-black text-foreground">
                <span>Total Amount</span>
                <span>{fmt(grandTotal)}</span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-violet-600 hover:bg-violet-700 text-white font-bold gap-1.5"
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Receipt className="w-3.5 h-3.5" />}
              Create Invoice
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
