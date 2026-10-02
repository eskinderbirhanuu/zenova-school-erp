"use client"

import { useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useCafeteriaProducts, useCreateCafeteriaOrder, useStudents, useWalletTransactions } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { ShoppingCart, Trash2, Plus, Minus, Search, Coffee } from "lucide-react"

export default function CafeteriaPosPage() {
  const [search, setSearch] = useState("")
  const [cart, setCart] = useState<{ product: any; qty: number }[]>([])
  const [paymentMethod, setPaymentMethod] = useState("cash")
  const [studentId, setStudentId] = useState("")
  const [checkingOut, setCheckingOut] = useState(false)
  const { data: products, isLoading } = useCafeteriaProducts({ limit: 50 })
  const { data: students } = useStudents({ limit: 500 } as any)
  const { data: wallets } = useWalletTransactions({ limit: 200 })
  const createOrderMutation = useCreateCafeteriaOrder()

  const walletByStudent = useMemo(() => {
    const map: Record<string, any> = {}
    for (const w of wallets || []) map[w.student_id] = w
    return map
  }, [wallets])

  const filtered = (products || []).filter((p: any) =>
    p.name?.toLowerCase().includes(search.toLowerCase())
  )

  const addToCart = (product: any) => {
    setCart((prev) => {
      const existing = prev.find((c: any) => c.product.id === product.id)
      if (existing) return prev.map((c: any) => c.product.id === product.id ? { ...c, qty: c.qty + 1 } : c)
      return [...prev, { product, qty: 1 }]
    })
  }

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) => prev.map((c: any) => {
      if (c.product.id !== productId) return c
      const newQty = c.qty + delta
      return newQty <= 0 ? null : { ...c, qty: newQty }
    }).filter(Boolean) as any)
  }

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((c: any) => c.product.id !== productId))
  }

  const total = cart.reduce((s, c) => s + toNumber(c.product.price) * c.qty, 0)

  const selectedWallet = studentId ? walletByStudent[studentId] : null
  const insufficientWallet =
    paymentMethod === "wallet" && selectedWallet && toNumber(selectedWallet.balance) < total

  const handleCheckout = async () => {
    if (cart.length === 0) return
    if (paymentMethod === "wallet" && !studentId) {
      toast({ title: "Select the paying student for wallet payments", variant: "destructive" })
      return
    }
    if (insufficientWallet) {
      toast({ title: "Insufficient wallet balance", variant: "destructive" })
      return
    }
    setCheckingOut(true)
    try {
      await createOrderMutation.mutateAsync({
        customer_type: paymentMethod === "wallet" ? "wallet" : "walk_in",
        customer_id: paymentMethod === "wallet" ? studentId : undefined,
        items: cart.map((c: any) => ({ product_id: c.product.id, quantity: c.qty })),
        payment_method: paymentMethod,
        status: "pending",
      } as any)
      toast({
        title: "Order placed successfully",
        description: paymentMethod === "wallet"
          ? `${formatCurrency(total)} charged to student wallet`
          : undefined,
      })
      setCart([])
      setStudentId("")
    } catch (e: any) {
      toast({
        title: "Failed to place order",
        description: e?.response?.data?.detail || "Check product stock and try again",
        variant: "destructive",
      })
    } finally {
      setCheckingOut(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Point of Sale</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {isLoading ? (
            <p className="text-center text-muted-foreground">Loading...</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filtered.map((p: any) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="rounded-lg border p-4 text-left hover:bg-muted/50 hover:border-primary/50 transition-all"
                >
                  <Coffee className="mb-2 h-6 w-6 text-muted-foreground" />
                  <p className="font-medium text-sm truncate">{p.name}</p>
                  <p className="text-sm font-mono text-green-600">{formatCurrency(p.price)}</p>
                </button>
              ))}
              {filtered.length === 0 && <p className="col-span-full text-center text-muted-foreground py-8">No products found</p>}
            </div>
          )}
        </div>

        <div>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" />Cart</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {cart.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Cart is empty</p>
              ) : (
                <>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {cart.map((c: any) => {
                      const price = toNumber(c.product.price)
                      return (
                        <div key={c.product.id} className="flex items-center justify-between rounded-md border p-2 text-sm">
                          <div className="flex-1 min-w-0">
                            <p className="truncate font-medium">{c.product.name}</p>
                            <p className="text-xs text-muted-foreground">{formatCurrency(price)} each</p>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => updateQty(c.product.id, -1)}><Minus className="h-3 w-3" /></Button>
                            <span className="w-6 text-center text-sm font-medium">{c.qty}</span>
                            <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => updateQty(c.product.id, 1)}><Plus className="h-3 w-3" /></Button>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-red-500" onClick={() => removeFromCart(c.product.id)}><Trash2 className="h-3 w-3" /></Button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <div className="space-y-3 border-t pt-3">
                    <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                      <SelectTrigger><SelectValue placeholder="Payment method" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="wallet">Student Wallet</SelectItem>
                      </SelectContent>
                    </Select>
                    {paymentMethod === "wallet" && (
                      <div className="space-y-1">
                        <Select value={studentId} onValueChange={setStudentId}>
                          <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
                          <SelectContent>
                            {(students || []).map((s: any) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.full_name || `${s.first_name} ${s.last_name}`} ({s.student_id})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {selectedWallet && (
                          <p className={`text-xs ${insufficientWallet ? "text-red-600" : "text-muted-foreground"}`}>
                            Wallet balance: {formatCurrency(selectedWallet.balance)}
                            {insufficientWallet && " — insufficient for this order"}
                          </p>
                        )}
                        {studentId && !selectedWallet && (
                          <p className="text-xs text-muted-foreground">No wallet found for this student yet.</p>
                        )}
                      </div>
                    )}
                    <div className="flex justify-between text-lg font-bold">
                      <span>Total</span><span>{formatCurrency(total)}</span>
                    </div>
                    <Button className="w-full" size="lg" onClick={handleCheckout} disabled={checkingOut || cart.length === 0 || insufficientWallet}>
                      {checkingOut ? "Processing..." : `Checkout ${formatCurrency(total)}`}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
