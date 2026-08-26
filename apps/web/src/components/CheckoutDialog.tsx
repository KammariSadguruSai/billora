import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { 
  Lock, CreditCard, CheckCircle2, ShieldCheck, QrCode, Smartphone, 
  Copy, Check, Building2, Sparkles, ArrowRight
} from 'lucide-react'
import { toast } from 'sonner'
import { paymentsApi } from '@/lib/api'
import { useQueryClient } from '@tanstack/react-query'

export function CheckoutDialog({ invoice, children, onSuccess }: { invoice: any, children: React.ReactNode, onSuccess?: () => void }) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [activeTab, setActiveTab] = useState<'upi' | 'card' | 'netbanking'>('upi')
  const [copied, setCopied] = useState(false)
  const qc = useQueryClient()

  const amount = parseFloat(invoice?.amount_due || invoice?.total || '0')
  const upiId = 'kammarisadgurusai@upi'
  const payeeName = 'Sadguru Sai'
  const invoiceNote = `Invoice ${invoice?.invoice_number || ''}`

  // UPI Link for mobile deeplinking & QR code
  const upiPayString = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(payeeName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(invoiceNote)}`
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&data=${encodeURIComponent(upiPayString)}`

  // Form States
  const [utrNumber, setUtrNumber] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvc, setCvc] = useState('')
  const [name, setName] = useState('')

  const copyUpiId = () => {
    navigator.clipboard.writeText(upiId)
    setCopied(true)
    toast.success('UPI ID copied to clipboard!')
    setTimeout(() => setCopied(false), 2000)
  }

  const formatCardNumber = (val: string) => {
    const cleaned = val.replace(/\D/g, '')
    const match = cleaned.match(/.{1,4}/g)
    return match ? match.join(' ') : cleaned
  }

  const formatExpiry = (val: string) => {
    const cleaned = val.replace(/\D/g, '')
    if (cleaned.length >= 3) {
      return `${cleaned.slice(0, 2)}/${cleaned.slice(2, 4)}`
    }
    return cleaned
  }

  const handleUpiPay = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await paymentsApi.processDummyPayment({
        invoice_id: invoice.id,
        amount: amount,
        payment_method: 'upi',
        utr_number: utrNumber || `UPI_${Date.now()}`,
        reference_number: utrNumber ? `UTR: ${utrNumber}` : `UPI (${upiId})`
      })

      setSuccess(true)
      setLoading(false)

      qc.invalidateQueries({ queryKey: ['invoices'] })
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['client-invoices-payments'] })

      if (onSuccess) onSuccess()

      setTimeout(() => {
        setOpen(false)
        setTimeout(() => setSuccess(false), 500)
      }, 2000)
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'UPI Payment submission failed')
      setLoading(false)
    }
  }

  const handleCardPay = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cardNumber || !expiry || !cvc || !name) {
      toast.error('Please fill in all card details')
      return
    }

    setLoading(true)

    setTimeout(async () => {
      try {
        const last4 = cardNumber.replace(/\D/g, '').slice(-4) || '1234'
        await paymentsApi.processDummyPayment({
          invoice_id: invoice.id,
          amount: amount,
          payment_method: 'card',
          card_last4: last4,
          reference_number: `Card ending in ${last4}`
        })

        setSuccess(true)
        setLoading(false)

        qc.invalidateQueries({ queryKey: ['invoices'] })
        qc.invalidateQueries({ queryKey: ['payments'] })
        qc.invalidateQueries({ queryKey: ['client-invoices-payments'] })

        if (onSuccess) onSuccess()

        setTimeout(() => {
          setOpen(false)
          setTimeout(() => setSuccess(false), 500)
        }, 2000)
      } catch (err) {
        toast.error('Card payment processing failed')
        setLoading(false)
      }
    }, 1200)
  }

  const handleOpenChange = (isOpen: boolean) => {
    if (!loading) {
      setOpen(isOpen)
      if (!isOpen) {
        setSuccess(false)
        setUtrNumber('')
        setCardNumber('')
        setExpiry('')
        setCvc('')
        setName('')
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="glass bg-card border border-border/80 max-w-lg p-0 overflow-hidden shadow-2xl rounded-2xl sm:rounded-3xl text-foreground">
        {/* Header Section */}
        <div className="bg-muted/40 border-b border-border/60 p-6">
          <div className="flex justify-between items-start mb-3">
            <div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Checkout Payment</p>
              <h2 className="text-xl font-extrabold text-foreground">Invoice #{invoice?.invoice_number}</h2>
            </div>
            <div className="text-right">
              <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 font-mono tracking-tight">
                ₹{amount.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full w-fit">
            <Lock className="w-3.5 h-3.5" /> Secure Instant Payment
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-border/60 bg-muted/20 px-6 pt-3 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('upi')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition-all cursor-pointer ${
              activeTab === 'upi'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-extrabold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Smartphone className="w-4 h-4 text-indigo-500" /> UPI App & QR
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('card')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition-all cursor-pointer ${
              activeTab === 'card'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-extrabold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <CreditCard className="w-4 h-4 text-purple-500" /> Credit / Debit Card
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('netbanking')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition-all cursor-pointer ${
              activeTab === 'netbanking'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-extrabold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Building2 className="w-4 h-4 text-emerald-500" /> Bank Transfer
          </button>
        </div>

        {/* Body Section */}
        <div className="p-6 relative max-h-[75vh] overflow-y-auto custom-scrollbar">
          <AnimatePresence mode="wait">
            {success ? (
              <motion.div 
                key="success"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex flex-col items-center justify-center py-8"
              >
                <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                </div>
                <h3 className="text-xl font-extrabold text-foreground mb-1">Payment Completed!</h3>
                <p className="text-xs text-muted-foreground text-center font-medium max-w-xs">
                  Your payment of <strong className="text-foreground">₹{amount.toLocaleString('en-IN')}</strong> for Invoice #{invoice?.invoice_number} has been recorded and verified.
                </p>
              </motion.div>
            ) : activeTab === 'upi' ? (
              <motion.div
                key="upi"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-5"
              >
                {/* VPA Info Box */}
                <div className="bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 border border-indigo-500/20 p-4 rounded-2xl">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider font-extrabold text-indigo-600 dark:text-indigo-400">Payee UPI VPA</p>
                      <p className="text-sm font-extrabold font-mono text-foreground mt-0.5">{upiId}</p>
                      <p className="text-[11px] text-muted-foreground font-semibold">Payee: {payeeName}</p>
                    </div>
                    <Button 
                      type="button"
                      onClick={copyUpiId}
                      variant="outline" 
                      size="sm" 
                      className="h-8 gap-1.5 text-xs font-bold border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 shrink-0"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy ID'}
                    </Button>
                  </div>
                </div>

                {/* QR Code Display (Desktop & Mobile) */}
                <div className="flex flex-col items-center justify-center p-4 bg-muted/20 border border-border/80 rounded-2xl text-center">
                  <p className="text-xs font-bold text-foreground mb-3 flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-indigo-500" /> Scan QR Code with any UPI App
                  </p>
                  <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-md">
                    <img 
                      src={qrCodeUrl} 
                      alt="UPI QR Code" 
                      className="w-48 h-48 object-contain rounded-xl" 
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground font-semibold mt-3">
                    Amount pre-filled: <strong className="text-foreground font-mono">₹{amount.toLocaleString('en-IN')}</strong>
                  </p>
                </div>

                {/* Mobile Deep Linking Apps */}
                <div>
                  <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Or Open directly in UPI App</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <a
                      href={upiPayString}
                      className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-border/80 bg-card hover:bg-indigo-500/10 hover:border-indigo-500/30 transition-all text-xs font-bold text-foreground"
                    >
                      <span>Google Pay</span>
                    </a>
                    <a
                      href={upiPayString}
                      className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-border/80 bg-card hover:bg-purple-500/10 hover:border-purple-500/30 transition-all text-xs font-bold text-foreground"
                    >
                      <span>PhonePe</span>
                    </a>
                    <a
                      href={upiPayString}
                      className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-border/80 bg-card hover:bg-cyan-500/10 hover:border-cyan-500/30 transition-all text-xs font-bold text-foreground"
                    >
                      <span>Paytm</span>
                    </a>
                    <a
                      href={upiPayString}
                      className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-border/80 bg-card hover:bg-emerald-500/10 hover:border-emerald-500/30 transition-all text-xs font-bold text-foreground"
                    >
                      <span>BHIM / Any</span>
                    </a>
                  </div>
                </div>

                {/* Confirm UTR / Ref Number Form */}
                <form onSubmit={handleUpiPay} className="pt-2 space-y-3">
                  <div>
                    <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                      12-Digit UPI Ref / UTR Number (Optional)
                    </label>
                    <Input
                      placeholder="e.g. 324190854321"
                      value={utrNumber}
                      onChange={e => setUtrNumber(e.target.value)}
                      className="bg-card font-mono text-sm"
                    />
                  </div>

                  <Button 
                    type="submit" 
                    disabled={loading} 
                    className="w-full h-12 text-sm gradient-brand border-0 text-white font-bold shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 transition-all rounded-xl gap-2 cursor-pointer"
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Verifying UPI Payment...
                      </div>
                    ) : (
                      `Confirm & Complete Payment (₹${amount.toLocaleString('en-IN')})`
                    )}
                  </Button>
                </form>
              </motion.div>
            ) : activeTab === 'card' ? (
              <motion.form 
                key="card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                onSubmit={handleCardPay} 
                className="space-y-4"
              >
                <div>
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Email Address</label>
                  <Input 
                    type="email" 
                    value={invoice?.client?.email || ''} 
                    readOnly 
                    className="bg-muted/40 text-muted-foreground focus:ring-0 cursor-not-allowed" 
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center justify-between">
                    <span>Card Information</span>
                    <div className="flex gap-1">
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-muted">VISA</span>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-muted">MC</span>
                    </div>
                  </label>
                  
                  <div className="rounded-xl border border-border/80 overflow-hidden bg-card shadow-2xs focus-within:ring-2 focus-within:ring-indigo-500">
                    <div className="relative border-b border-border/60">
                      <CreditCard className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input 
                        type="text"
                        placeholder="0000 0000 0000 0000"
                        maxLength={19}
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                        className="w-full bg-transparent pl-10 pr-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none font-mono"
                      />
                    </div>
                    <div className="flex">
                      <div className="w-1/2 border-r border-border/60">
                        <input 
                          type="text"
                          placeholder="MM/YY"
                          maxLength={5}
                          value={expiry}
                          onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                          className="w-full bg-transparent px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none font-mono"
                        />
                      </div>
                      <div className="w-1/2 relative">
                        <input 
                          type="text"
                          placeholder="CVC"
                          maxLength={4}
                          value={cvc}
                          onChange={(e) => setCvc(e.target.value.replace(/\D/g, ''))}
                          className="w-full bg-transparent px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none font-mono"
                        />
                        <ShieldCheck className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Cardholder Name</label>
                  <Input 
                    type="text" 
                    placeholder="e.g. Sadguru Sai"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="bg-card text-foreground" 
                  />
                </div>

                <div className="pt-2">
                  <Button 
                    type="submit" 
                    disabled={loading} 
                    className="w-full h-12 text-sm gradient-brand border-0 text-white font-bold shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 transition-all rounded-xl cursor-pointer"
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Processing Card...
                      </div>
                    ) : (
                      `Pay ₹${amount.toLocaleString('en-IN')} via Card`
                    )}
                  </Button>
                </div>
              </motion.form>
            ) : (
              <motion.div
                key="netbanking"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-4"
              >
                <div className="p-4 rounded-2xl bg-muted/20 border border-border/80 space-y-2 text-xs font-medium text-foreground">
                  <p className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 mb-2">Direct Bank Account Transfer</p>
                  <div className="flex justify-between border-b border-border/40 pb-1.5">
                    <span className="text-muted-foreground">Account Name:</span>
                    <span className="font-bold">Sadguru Sai / PM Invoice</span>
                  </div>
                  <div className="flex justify-between border-b border-border/40 pb-1.5">
                    <span className="text-muted-foreground">UPI / VPA ID:</span>
                    <span className="font-bold font-mono">kammarisadgurusai@upi</span>
                  </div>
                  <div className="flex justify-between border-b border-border/40 pb-1.5">
                    <span className="text-muted-foreground">Account Number:</span>
                    <span className="font-bold font-mono">50100492817462</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">IFSC Code:</span>
                    <span className="font-bold font-mono">HDFC0001234</span>
                  </div>
                </div>

                <form onSubmit={handleUpiPay} className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                      NEFT / IMPS / Reference UTR No
                    </label>
                    <Input
                      placeholder="e.g. 324109854321"
                      value={utrNumber}
                      onChange={e => setUtrNumber(e.target.value)}
                      className="bg-card font-mono text-sm"
                    />
                  </div>

                  <Button 
                    type="submit" 
                    disabled={loading} 
                    className="w-full h-12 text-sm gradient-brand border-0 text-white font-bold shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 transition-all rounded-xl cursor-pointer"
                  >
                    {loading ? 'Submitting Transfer...' : `Confirm Bank Transfer (₹${amount.toLocaleString('en-IN')})`}
                  </Button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  )
}
