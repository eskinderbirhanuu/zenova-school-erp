"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useCafeteriaProducts, useCreateCafeteriaOrder } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/currency"
import { ShoppingCart, Trash2, Plus, Minus, Search, Coffee } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Point of Sale",
    searchPlaceholder: "Search products...",
    loading: "Loading...",
    noProducts: "No products found",
    cart: "Cart",
    emptyCart: "Cart is empty",
    each: "${price} each",
    total: "Total",
    processing: "Processing...",
    checkout: "Checkout ${total}",
    orderPlaced: "Order placed successfully",
    orderFailed: "Failed to place order",
  },
  am: {
    title: "የሽያጭ ነጥብ",
    searchPlaceholder: "ምርቶችን ፈልግ...",
    loading: "በመጫን ላይ...",
    noProducts: "ምርቶች አልተገኙም",
    cart: "ጋሪ",
    emptyCart: "ጋሪው ባዶ ነው",
    each: "${price} በአንድ",
    total: "ጠቅላላ",
    processing: "በሂደት ላይ...",
    checkout: "ክፍያ ${total}",
    orderPlaced: "ትዕዛዙ በተሳካ ሁኔታ ተሰጥቷል",
    orderFailed: "ትዕዛዙን መስጠት አልተሳካም",
  },
  om: {
    title: "Bakka Gurgurtaa",
    searchPlaceholder: "Oomishaalee barbaadi...",
    loading: "Fe'aa jira...",
    noProducts: "Oomishni hin argamne",
    cart: "Gaarii",
    emptyCart: "Gaariin duwwaa dha",
    each: "${price} tokkoon tokkoon",
    total: "Waliigala",
    processing: "Hojjetamaa jira...",
    checkout: "Kaffaltii ${total}",
    orderPlaced: "Ajajni milkaa'inaan kennamteera",
    orderFailed: "Ajaja kennuu hin dandeenye",
  },
  ti: {
    title: "ናይ መሸጢ ነጥቢ",
    searchPlaceholder: "ምርታት ድለ...",
    loading: "ይጽዓን ኣሎ...",
    noProducts: "ምርታት ኣይተረኽቡን",
    cart: "ዓረብያ",
    emptyCart: "ዓረብያ ባዶ እያ",
    each: "${price} ንነፍሲ ወከፍ",
    total: "ጠቕላላ",
    processing: "ኣብ ምስራሕ ኣሎ...",
    checkout: "ክፈል ${total}",
    orderPlaced: "ትእዛዝ ብዕውት ተቐቢሉ",
    orderFailed: "ትእዛዝ ምቕባል ኣይሰለጠን",
  },
}

export default function CafeteriaPosPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const [cart, setCart] = useState<{ product: any; qty: number }[]>([])
  const [checkingOut, setCheckingOut] = useState(false)
  const { data: products, isLoading } = useCafeteriaProducts({ limit: 50 })
  const createOrderMutation = useCreateCafeteriaOrder()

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

  const total = cart.reduce((s, c) => s + Number(c.product.price || c.product.unit_price || 0) * c.qty, 0)

  const handleCheckout = async () => {
    if (cart.length === 0) return
    setCheckingOut(true)
    try {
      await createOrderMutation.mutateAsync({
        items: cart.map((c: any) => ({ product_id: c.product.id, quantity: c.qty, unit_price: c.product.price || c.product.unit_price })),
        total_amount: total,
      } as any)
      toast({ title: t.orderPlaced })
      setCart([])
    } catch {
      toast({ title: t.orderFailed, variant: "destructive" })
    } finally {
      setCheckingOut(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.title}</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder={t.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {isLoading ? (
            <p className="text-center text-muted-foreground">{t.loading}</p>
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
                  <p className="text-sm font-mono text-green-600">{formatCurrency(p.price || p.unit_price || 0)}</p>
                </button>
              ))}
              {filtered.length === 0 && <p className="col-span-full text-center text-muted-foreground py-8">{t.noProducts}</p>}
            </div>
          )}
        </div>

        <div>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" />{t.cart}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {cart.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">{t.emptyCart}</p>
              ) : (
                <>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {cart.map((c: any) => {
                      const price = Number(c.product.price || c.product.unit_price || 0)
                      return (
                        <div key={c.product.id} className="flex items-center justify-between rounded-md border p-2 text-sm">
                          <div className="flex-1 min-w-0">
                            <p className="truncate font-medium">{c.product.name}</p>
                            <p className="text-xs text-muted-foreground">{t.each.replace("{price}", price.toFixed(2))}</p>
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
                  <div className="border-t pt-3">
                    <div className="flex justify-between text-lg font-bold">
                      <span>{t.total}</span><span>${total.toFixed(2)}</span>
                    </div>
                    <Button className="w-full mt-3" size="lg" onClick={handleCheckout} disabled={checkingOut || cart.length === 0}>
                      {checkingOut ? t.processing : t.checkout.replace("{total}", total.toFixed(2))}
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
