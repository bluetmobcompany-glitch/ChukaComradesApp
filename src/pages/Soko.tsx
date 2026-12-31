import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { ArrowRight, CheckCircle2, MapPin, MessageCircle, Phone, Search, ShieldCheck, ShoppingBag, Store, X, SlidersHorizontal, Plus, ImagePlus, Pencil, Pause, Play, Check, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import './Soko.css'
import SokoServices from './SokoServices'

const BASE = import.meta.env.BASE_URL
const CATEGORIES = ['All items','Electronics','Fashion','Books & Notes','Food & Groceries','Beauty & Personal Care','Home & Living','Services','Sports & Gaming','Other'] as const

type BuyerRequest = {
  id: string
  buyer_id: string
  buyer_name: string
  buyer_phone: string
  buyer_whatsapp: string
  title: string
  description: string
  category: string
  location: string
  status: 'open' | 'fulfilled' | 'closed'
  created_at: string
  expires_at: string
}

type Listing = {
  id: string
  seller_id: string
  seller_name: string
  seller_whatsapp: string
  seller_phone: string | null
  title: string
  description: string
  category: string
  item_condition: string
  price_kes: number | null
  location: string
  image_url: string | null
  status: string
  created_at: string
}

function normalizeKenyanPhone(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.startsWith('254') && digits.length === 12) return digits
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`
  if (digits.length === 9 && /^[17]/.test(digits)) return `254${digits}`
  return null
}

function money(value: number | null) {
  return value === null ? 'Price on request' : `KSh ${Number(value).toLocaleString('en-KE')}`
}

function timeAgo(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Recently posted'
  const days = Math.floor((Date.now() - date.getTime()) / 86400000)
  if (days < 1) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })
}

export default function Soko({ user }: { user: User | null }) {
  const [phone, setPhone] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [listings, setListings] = useState<Listing[]>([])
  const [listingsLoading, setListingsLoading] = useState(false)
  const [listingsError, setListingsError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All items')
  const [locationFilter, setLocationFilter] = useState('')
  const [priceFilter, setPriceFilter] = useState('any')
  const [sortOrder, setSortOrder] = useState<'newest'|'price-low'|'price-high'>('newest')
  const [selected, setSelected] = useState<Listing | null>(null)
  const [myListings, setMyListings] = useState<Listing[]>([])
  const [activeTab, setActiveTab] = useState<'browse' | 'mine' | 'requests' | 'my-requests'>('browse')
  const [buyerRequests, setBuyerRequests] = useState<BuyerRequest[]>([])
  const [myRequests, setMyRequests] = useState<BuyerRequest[]>([])
  const [showRequestForm, setShowRequestForm] = useState(false)
  const [requestSaving, setRequestSaving] = useState(false)
  const [requestError, setRequestError] = useState('')
  const [requestNotice, setRequestNotice] = useState('')
  const [requestTitle, setRequestTitle] = useState('')
  const [requestDescription, setRequestDescription] = useState('')
  const [requestCategory, setRequestCategory] = useState('Electronics')
  const [requestLocation, setRequestLocation] = useState('Chuka')
  const [showListingForm, setShowListingForm] = useState(false)
  const [editingListing, setEditingListing] = useState<Listing | null>(null)
  const [listingSaving, setListingSaving] = useState(false)
  const [listingError, setListingError] = useState('')
  const [listingTitle, setListingTitle] = useState('')
  const [listingDescription, setListingDescription] = useState('')
  const [listingCategory, setListingCategory] = useState('Electronics')
  const [listingCondition, setListingCondition] = useState('Good')
  const [listingPrice, setListingPrice] = useState('')
  const [listingLocation, setListingLocation] = useState('Chuka')
  const [listingImage, setListingImage] = useState<File | null>(null)
  const [listingImagePreview, setListingImagePreview] = useState('')
  const [listingNotice, setListingNotice] = useState('')
  const paymentReturnHandled = useRef(false)

  useEffect(() => {
    let active = true
    async function loadContactDetails() {
      if (!user || !supabase) {
        if (active) {
          if (user && !supabase) setError('Supabase is not configured. Please try again after the app configuration is fixed.')
          setLoading(false)
        }
        return
      }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('phone,whatsapp')
        .eq('id', user.uid)
        .maybeSingle()
      if (!active) return
      if (loadError) {
        setError(`We couldn't load your contact details: ${loadError.message}`)
      } else {
        const next = { phone: data?.phone ?? null, whatsapp: data?.whatsapp ?? null }
        setPhone(next.phone ?? '')
        setWhatsapp(next.whatsapp ?? '')
        setReady(Boolean(next.phone && next.whatsapp))
      }
      setLoading(false)
    }
    void loadContactDetails()
    return () => { active = false }
  }, [user])

  useEffect(() => {
    let active = true
    async function loadListings() {
      if (!ready || !supabase) return
      setListingsLoading(true)
      setListingsError('')
      const { data, error: loadError } = await supabase.from('soko_listings')
        .select('id,seller_id,seller_name,seller_whatsapp,seller_phone,title,description,category,item_condition,price_kes,location,image_url,status,created_at')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(300)
      if (!active) return
      if (loadError) setListingsError(`Could not load marketplace listings: ${loadError.message}`)
      else setListings((data ?? []) as Listing[])
      setListingsLoading(false)
    }
    void loadListings()
    return () => { active = false }
  }, [ready])

  useEffect(() => {
    let active = true
    async function loadMyListings() {
      if (!ready || !user || !supabase) return
      const { data, error: loadError } = await supabase.from('soko_listings')
        .select('id,seller_id,seller_name,seller_whatsapp,seller_phone,title,description,category,item_condition,price_kes,location,image_url,status,created_at')
        .eq('seller_id', user.uid)
        .order('created_at', { ascending: false })
        .limit(100)
      if (!active) return
      if (loadError) setListingError(`Could not load your listings: ${loadError.message}`)
      else setMyListings((data ?? []) as Listing[])
    }
    void loadMyListings()
    return () => { active = false }
  }, [ready, user])

  useEffect(() => {
    let active = true
    async function loadBuyerRequests() {
      if (!ready || !user || !supabase) return
      const columns = 'id,buyer_id,buyer_name,buyer_phone,buyer_whatsapp,title,description,category,location,status,created_at,expires_at'
      const [publicResult, mineResult] = await Promise.all([
        supabase.from('soko_requests').select(columns).eq('status', 'open').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(100),
        supabase.from('soko_requests').select(columns).eq('buyer_id', user.uid).order('created_at', { ascending: false }).limit(100),
      ])
      if (!active) return
      if (publicResult.error) setRequestError(`Could not load buyer requests: ${publicResult.error.message}`)
      else setBuyerRequests((publicResult.data ?? []) as BuyerRequest[])
      if (mineResult.error) setRequestError(`Could not load your requests: ${mineResult.error.message}`)
      else setMyRequests((mineResult.data ?? []) as BuyerRequest[])
    }
    void loadBuyerRequests()
    return () => { active = false }
  }, [ready, user])

  useEffect(() => {
    if (!ready || !user || !supabase || paymentReturnHandled.current) return
    const hash = window.location.hash
    const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : ''
    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(hashQuery)
    const reference = searchParams.get('reference') || searchParams.get('trxref') || hashParams.get('reference') || hashParams.get('trxref')
    if (!reference) return

    paymentReturnHandled.current = true
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/soko`)
    if (reference.startsWith('soko-request-')) {
      setActiveTab('my-requests')
      setRequestNotice('Checking your KSh 20 request payment…')
      void (async () => {
        const { data: paymentResult, error: paymentError } = await supabase.functions.invoke('soko-paystack', {
          body: { action: 'verify_request', reference },
        })
        if (paymentError || !paymentResult?.success) {
          setRequestNotice('Your payment is not confirmed yet. If you completed payment, wait a moment and refresh My Requests.')
          setRequestError(paymentError?.message || paymentResult?.error || 'Payment confirmation is still pending.')
          return
        }
        const columns = 'id,buyer_id,buyer_name,buyer_phone,buyer_whatsapp,title,description,category,location,status,created_at,expires_at'
        const [mineResult, publicResult] = await Promise.all([
          supabase.from('soko_requests').select(columns).eq('buyer_id', user.uid).order('created_at', { ascending: false }).limit(100),
          supabase.from('soko_requests').select(columns).eq('status', 'open').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(100),
        ])
        if (mineResult.data) setMyRequests(mineResult.data as BuyerRequest[])
        if (publicResult.data) setBuyerRequests(publicResult.data as BuyerRequest[])
        setRequestError('')
        setRequestNotice('Payment confirmed. Your request is now visible to sellers on Chuka Soko.')
      })()
      return
    }
    setActiveTab('mine')
    setListingNotice('Checking your Paystack payment…')
    void (async () => {
      const { data: paymentResult, error: paymentError } = await supabase.functions.invoke('soko-paystack', {
        body: { action: 'verify_listing', reference },
      })
      if (paymentError || !paymentResult?.success) {
        setListingNotice('Your payment is not confirmed yet. If you completed payment, wait a moment and refresh My Listings.')
        setListingError(paymentError?.message || paymentResult?.error || 'Payment confirmation is still pending.')
        return
      }
      const columns = 'id,seller_id,seller_name,seller_whatsapp,seller_phone,title,description,category,item_condition,price_kes,location,image_url,status,created_at'
      const [mineResult, publicResult] = await Promise.all([
        supabase.from('soko_listings').select(columns).eq('seller_id', user.uid).order('created_at', { ascending: false }).limit(100),
        supabase.from('soko_listings').select(columns).eq('status', 'active').order('created_at', { ascending: false }).limit(60),
      ])
      if (mineResult.data) setMyListings(mineResult.data as Listing[])
      if (publicResult.data) setListings(publicResult.data as Listing[])
      setListingError('')
      setListingNotice('Payment confirmed. Your listing is now live on Chuka Soko.')
    })()
  }, [ready, user])

  function resetRequestForm() {
    setShowRequestForm(false)
    setRequestTitle('')
    setRequestDescription('')
    setRequestCategory('Electronics')
    setRequestLocation('Chuka')
    setRequestError('')
  }

  async function saveBuyerRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user || !supabase) return
    const normalizedPhone = normalizeKenyanPhone(phone)
    const normalizedWhatsapp = normalizeKenyanPhone(whatsapp)
    if (!normalizedPhone || !normalizedWhatsapp) {
      setRequestError('Update your Soko phone and WhatsApp details before posting a request.')
      return
    }
    if (requestTitle.trim().length < 3) {
      setRequestError('Enter what you need using at least 3 characters.')
      return
    }
    setRequestSaving(true)
    setRequestError('')
    setRequestNotice('')
    try {
      const { data: submission, error: submitError } = await supabase.functions.invoke('soko-paystack', {
        body: {
          action: 'initialize_request',
          request: {
            title: requestTitle.trim(),
            description: requestDescription.trim(),
            category: requestCategory,
            location: requestLocation.trim() || 'Chuka',
          },
        },
      })
      if (submitError) throw submitError
      if (!submission?.success) throw new Error(submission?.error || 'Could not submit this request.')
      if (submission.requires_payment) {
        if (!submission.authorization_url) throw new Error('Could not start Paystack checkout.')
        setRequestNotice('The first 5 requests are free. This request costs KSh 20. Redirecting to Paystack…')
        resetRequestForm()
        setActiveTab('my-requests')
        window.location.assign(submission.authorization_url)
        return
      }
      const data = submission.request as BuyerRequest
      setMyRequests(current => [data, ...current])
      setBuyerRequests(current => [data, ...current])
      setRequestNotice(`Your request is live. Free requests remaining: ${submission.free_requests_remaining ?? 0}.`)
      resetRequestForm()
      setActiveTab('my-requests')
    } catch (cause) {
      setRequestError(cause instanceof Error ? cause.message : 'Could not post your request. Please try again.')
    } finally {
      setRequestSaving(false)
    }
  }

  async function changeBuyerRequestStatus(item: BuyerRequest, status: 'fulfilled' | 'closed' | 'open') {
    if (!supabase || !user) return
    const { error: updateError } = await supabase.from('soko_requests')
      .update({ status }).eq('id', item.id).eq('buyer_id', user.uid)
    if (updateError) { setRequestError(updateError.message); return }
    setMyRequests(current => current.map(row => row.id === item.id ? { ...row, status } : row))
    setBuyerRequests(current => status === 'open'
      ? [{ ...item, status: 'open' }, ...current.filter(row => row.id !== item.id)]
      : current.filter(row => row.id !== item.id))
  }

  async function deleteBuyerRequest(item: BuyerRequest) {
    if (!supabase || !user || !window.confirm(`Delete "${item.title}" permanently?`)) return
    const { error: deleteError } = await supabase.from('soko_requests')
      .delete().eq('id', item.id).eq('buyer_id', user.uid)
    if (deleteError) { setRequestError(deleteError.message); return }
    setMyRequests(current => current.filter(row => row.id !== item.id))
    setBuyerRequests(current => current.filter(row => row.id !== item.id))
  }

  function resetListingForm() {
    setShowListingForm(false)
    setEditingListing(null)
    setListingTitle('')
    setListingDescription('')
    setListingCategory('Electronics')
    setListingCondition('Good')
    setListingPrice('')
    setListingLocation('Chuka')
    setListingImage(null)
    setListingImagePreview('')
    setListingError('')
  }

  function startEditListing(item: Listing) {
    setEditingListing(item)
    setListingTitle(item.title)
    setListingDescription(item.description || '')
    setListingCategory(item.category)
    setListingCondition(item.item_condition)
    setListingPrice(item.price_kes === null ? '' : String(item.price_kes))
    setListingLocation(item.location)
    setListingImage(null)
    setListingImagePreview(item.image_url || '')
    setListingError('')
    setShowListingForm(true)
  }

  async function saveListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user || !supabase) return
    if (listingTitle.trim().length < 3) { setListingError('Enter a title with at least 3 characters.'); return }
    if (listingPrice.trim() && (!Number.isFinite(Number(listingPrice)) || Number(listingPrice) <= 0)) {
      setListingError('Enter a valid price or leave it blank for Price on request.')
      return
    }
    if (editingListing && listingPrice.trim() && (!Number.isFinite(Number(listingPrice)) || Number(listingPrice) < 0)) {
      setListingError('Enter a valid price.')
      return
    }
    if (listingImage && (!['image/jpeg','image/png','image/webp'].includes(listingImage.type) || listingImage.size > 5 * 1024 * 1024)) {
      setListingError('Choose a JPG, PNG or WebP image smaller than 5 MB.')
      return
    }
    setListingSaving(true)
    setListingError('')
    setListingNotice('')
    let uploadedPath = ''
    try {
      let imageUrl = editingListing?.image_url || null
      if (listingImage) {
        const extension = listingImage.type === 'image/png' ? 'png' : listingImage.type === 'image/webp' ? 'webp' : 'jpg'
        uploadedPath = `${user.uid}/${crypto.randomUUID()}.${extension}`
        const { error: uploadError } = await supabase.storage.from('soko-listing-images').upload(uploadedPath, listingImage, { contentType: listingImage.type, upsert: false })
        if (uploadError) throw uploadError
        imageUrl = supabase.storage.from('soko-listing-images').getPublicUrl(uploadedPath).data.publicUrl
      }

      if (editingListing) {
        const values = {
          seller_id: user.uid,
          seller_name: user.displayName?.trim() || 'Chuka Comrade',
          seller_whatsapp: normalizeKenyanPhone(whatsapp) || '',
          seller_phone: normalizeKenyanPhone(phone),
          title: listingTitle.trim(),
          description: listingDescription.trim(),
          category: listingCategory,
          item_condition: listingCondition,
          price_kes: listingPrice.trim() ? Number(listingPrice) : null,
          location: listingLocation.trim() || 'Chuka',
          image_url: imageUrl,
        }
        const { error: updateError } = await supabase.from('soko_listings')
          .update(values).eq('id', editingListing.id).eq('seller_id', user.uid)
        if (updateError) throw updateError
        const { data, error: refreshError } = await supabase.from('soko_listings')
          .select('id,seller_id,seller_name,seller_whatsapp,seller_phone,title,description,category,item_condition,price_kes,location,image_url,status,created_at')
          .eq('seller_id', user.uid).order('created_at', { ascending: false }).limit(100)
        if (refreshError) throw refreshError
        setMyListings((data ?? []) as Listing[])
        setListingNotice('Your listing has been updated.')
        resetListingForm()
        setActiveTab('mine')
        return
      }

      const sellerWhatsapp = normalizeKenyanPhone(whatsapp)
      const sellerPhone = normalizeKenyanPhone(phone)
      if (!sellerWhatsapp || !sellerPhone) throw new Error('Update your Soko phone and WhatsApp details before publishing.')
      const { data: createdListing, error: createError } = await supabase.from('soko_listings')
        .insert({
          seller_id: user.uid,
          seller_name: user.displayName?.trim() || 'Chuka Comrade',
          seller_whatsapp: sellerWhatsapp,
          seller_phone: sellerPhone,
          title: listingTitle.trim(),
          description: listingDescription.trim(),
          category: listingCategory,
          item_condition: listingCondition,
          price_kes: listingPrice.trim() ? Number(listingPrice) : null,
          location: listingLocation.trim() || 'Chuka',
          image_url: imageUrl,
          status: 'active',
        })
        .select('id,seller_id,seller_name,seller_whatsapp,seller_phone,title,description,category,item_condition,price_kes,location,image_url,status,created_at')
        .single()
      if (createError) throw createError
      setMyListings(current => [createdListing as Listing, ...current.filter(item => item.id !== createdListing.id)])
      setListings(current => [createdListing as Listing, ...current.filter(item => item.id !== createdListing.id)])
      setListingNotice('Your listing is live on Chuka Soko. Publishing product listings is free.')
      resetListingForm()
      setActiveTab('mine')
    } catch (cause) {
      if (uploadedPath) await supabase.storage.from('soko-listing-images').remove([uploadedPath])
      setListingError(cause instanceof Error ? cause.message : 'Could not save this listing. Please try again.')
    } finally {
      setListingSaving(false)
    }
  }

  async function changeListingStatus(item: Listing, status: 'active' | 'paused' | 'sold') {
    if (!supabase || !user) return
    const { error: updateError } = await supabase.from('soko_listings').update({ status }).eq('id', item.id).eq('seller_id', user.uid)
    if (updateError) { setListingError(updateError.message); return }
    setMyListings(current => current.map(row => row.id === item.id ? { ...row, status } : row))
    if (status === 'active') setListings(current => [{ ...item, status: 'active' }, ...current.filter(row => row.id !== item.id)])
    else setListings(current => current.filter(row => row.id !== item.id))
  }

  async function deleteListing(item: Listing) {
    if (!supabase || !user || !window.confirm(`Delete "${item.title}" permanently?`)) return
    const { error: deleteError } = await supabase.from('soko_listings').delete().eq('id', item.id).eq('seller_id', user.uid)
    if (deleteError) { setListingError(deleteError.message); return }
    setMyListings(current => current.filter(row => row.id !== item.id))
    setListings(current => current.filter(row => row.id !== item.id))
    if (item.image_url) {
      const marker = '/storage/v1/object/public/soko-listing-images/'
      const index = item.image_url.indexOf(marker)
      if (index >= 0) await supabase.storage.from('soko-listing-images').remove([decodeURIComponent(item.image_url.slice(index + marker.length))])
    }
  }

  async function saveContactDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user || !supabase) {
      setError('Please sign in to Chuka Comrades before setting up Soko.')
      return
    }
    const normalizedPhone = normalizeKenyanPhone(phone)
    const normalizedWhatsapp = normalizeKenyanPhone(whatsapp)
    if (!normalizedPhone || !normalizedWhatsapp) {
      setError('Enter valid Kenyan numbers, for example 0712345678 or 254712345678.')
      return
    }
    setSaving(true)
    setError('')
    const values = { phone: normalizedPhone, whatsapp: normalizedWhatsapp }
    try {
      const { data, error: updateError } = await supabase.from('profiles')
        .update(values).eq('id', user.uid).select('id').maybeSingle()
      if (updateError) throw updateError
      if (!data) {
        const { error: insertError } = await supabase.from('profiles').upsert({
          id: user.uid,
          email: user.email,
          display_name: user.displayName,
          photo_url: user.photoURL,
          ...values,
        }, { onConflict: 'id' })
        if (insertError) throw insertError
      }
      setPhone(values.phone)
      setWhatsapp(values.whatsapp)
      setReady(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your contact details. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const visibleListings = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const area = locationFilter.trim().toLowerCase()
    return listings.filter(item => {
      const categoryMatch = category === 'All items' || item.category === category
      const textMatch = !needle || [item.title, item.description, item.category, item.location, item.seller_name].join(' ').toLowerCase().includes(needle)
      const locationMatch = !area || item.location.toLowerCase().includes(area)
      const price = Number(item.price_kes || 0)
      const priceMatch = priceFilter === 'any' || (priceFilter === 'under-500' && price > 0 && price <= 500) || (priceFilter === '500-2000' && price >= 500 && price <= 2000) || (priceFilter === 'over-2000' && price > 2000) || (priceFilter === 'on-request' && !item.price_kes)
      return categoryMatch && textMatch && locationMatch && priceMatch
    }).sort((a,b) => sortOrder === 'price-low' ? Number(a.price_kes || 0)-Number(b.price_kes || 0) : sortOrder === 'price-high' ? Number(b.price_kes || 0)-Number(a.price_kes || 0) : new Date(b.created_at).getTime()-new Date(a.created_at).getTime())
  }, [listings, query, category, locationFilter, priceFilter, sortOrder])

  if (!user) {
    return <main className="soko-page">
      <header className="soko-topbar"><div className="soko-topbar-brands"><a href="#/my-class" className="soko-chuka-brand"><img src={`${BASE}chukalogo.png`} alt="Chuka University crest" /><span>Chuka Comrades</span></a><a href="#/soko" className="soko-brand"><img src={`${BASE}soko-logo.svg`} alt="Chuka Soko" /></a></div><a href="#/my-class" className="soko-back-link"><ArrowRight size={16} className="soko-back-icon"/> Back to Chuka Comrades</a></header>
      <section className="soko-signin-card"><img src={`${BASE}soko-logo.svg`} alt="Chuka Soko" /><h1>Sign in to continue</h1><p>Chuka Soko is part of your Chuka Comrades account. Sign in first, then set up your contact details.</p><a href="#/my-class" className="soko-primary-button">Go to sign in <ArrowRight size={17}/></a></section>
    </main>
  }

  return <main className="soko-page">
    <header className="soko-topbar">
      <div className="soko-topbar-brands"><a href="#/my-class" className="soko-chuka-brand"><img src={`${BASE}chukalogo.png`} alt="Chuka University crest" /><span>Chuka Comrades</span></a><a href="#/soko" className="soko-brand"><img src={`${BASE}soko-logo.svg`} alt="Chuka Soko" /></a></div>
      <div className="soko-topbar-right"><span className="soko-location"><MapPin size={15}/> Chuka, Kenya</span><span className="soko-user-greeting">Hi, {user.displayName?.split(' ')[0] || 'Comrade'}</span><a href="#/my-class" className="soko-back-link"><ArrowRight size={16} className="soko-back-icon"/> Back to Chuka Comrades</a></div>
    </header>

    <section className="soko-hero soko-hero-card">
      <div className="soko-hero-brandline">
        <img src="https://bluetmobcompany-glitch.github.io/ChukaComradesApp/soko-logo.svg" alt="Chuka Soko shopping cart logo" />
        <span>CHUKA SOKO</span>
      </div>
      <div className="soko-hero-copy">
        <span className="soko-eyebrow"><span/> THE CHUKA CAMPUS MARKETPLACE</span>
        <h1>Find it. Connect.<br/><em>Get it done.</em></h1>
        <p>Buy, sell, request and discover what you need around the Chuka community.</p>
        <div className="soko-hero-points"><span><ShoppingBag size={16}/> Buy & sell</span><span><MessageCircle size={16}/> Connect on WhatsApp</span><span><ShieldCheck size={16}/> Chuka community</span></div>
      </div>
      <div className="soko-search"><Search size={19}/><input aria-label="Search all of Chuka Soko" placeholder="Try laptop, bedsitter, laundry, food, printing…" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") document.getElementById("soko-listings")?.scrollIntoView({ behavior: "smooth" }) }} /><button type="button" onClick={() => document.getElementById('soko-listings')?.scrollIntoView({ behavior: 'smooth' })}>Find</button></div>
    </section>

    <nav className="soko-discovery-nav" aria-label="Explore Chuka Soko">
      <button type="button" onClick={() => document.getElementById('soko-listings')?.scrollIntoView({behavior:'smooth'})}><ShoppingBag size={18}/><span><strong>Shop products</strong><small>Find items for sale</small></span><ArrowRight size={15}/></button>
      <button type="button" onClick={() => document.getElementById('soko-services')?.scrollIntoView({behavior:'smooth'})}><Store size={18}/><span><strong>Find services & stores</strong><small>Discover local providers</small></span><ArrowRight size={15}/></button>
      <button type="button" onClick={() => {setActiveTab('requests');document.getElementById('soko-listings')?.scrollIntoView({behavior:'smooth'})}}><MessageCircle size={18}/><span><strong>What people need</strong><small>Browse buyer requests</small></span><ArrowRight size={15}/></button>
    </nav>

    {loading ? <section className="soko-loading">Preparing your marketplace…</section> : !ready ? <section className="soko-setup-wrap">
      <div className="soko-setup-card">
        <div className="soko-setup-icon"><Store size={23}/></div>
        <span className="soko-eyebrow">ONE-TIME SETUP</span>
        <h2>Welcome to Chuka Soko</h2>
        <p>Before you start buying, selling or posting requests, tell the Chuka community how to reach you. You only need to do this once.</p>
        <form className="soko-contact-form" onSubmit={event => void saveContactDetails(event)}>
          <label>Phone number <span>Used as your Soko contact identity</span><input type="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={event => setPhone(event.target.value)} required /></label>
          <label>WhatsApp number <span>Where buyers and sellers can message you</span><input type="tel" autoComplete="tel" placeholder="0712 345 678" value={whatsapp} onChange={event => setWhatsapp(event.target.value)} required /></label>
          <button className="soko-primary-button" type="submit" disabled={saving}>{saving ? 'Saving your details…' : 'Save and enter Soko'} <ArrowRight size={17}/></button>
          <small className="soko-form-note">You can use the same number for both. No OTP or phone verification is required.</small>
          {error && <p className="soko-error" role="alert">{error}</p>}
        </form>
      </div>
      <aside className="soko-setup-aside"><img src={`${BASE}soko-logo.svg`} alt="" /><h3>Your campus marketplace</h3><p>One Chuka Comrades account. One Soko identity for buying, selling and requests.</p><ul><li><CheckCircle2 size={16}/> Browse the marketplace</li><li><CheckCircle2 size={16}/> Contact sellers on WhatsApp</li><li><CheckCircle2 size={16}/> Post items and requests</li></ul></aside>
    </section> : <>
      <section className="soko-market-wrap" id="soko-listings">
        <div className="soko-market-heading"><div><span className="soko-eyebrow">MADE FOR THE CHUKA COMMUNITY</span><h2>{activeTab === 'browse' ? 'Explore the marketplace' : activeTab === 'mine' ? 'My seller dashboard' : activeTab === 'requests' ? 'What students need' : 'My buyer requests'}</h2><p>{activeTab === 'browse' ? 'Find affordable items, useful services and great deals from around campus.' : activeTab === 'mine' ? 'Manage your products and services listed on Chuka Soko.' : activeTab === 'requests' ? 'Help fellow students find the products and services they are looking for.' : 'Track, fulfil or close the things you have asked the community to find.'}</p></div><div className="soko-market-actions"><button type="button" className="soko-contact-edit" onClick={() => setReady(false)}>Edit contact details</button><button type="button" className="soko-sell-button" onClick={() => { resetRequestForm(); setShowRequestForm(true) }}><Plus size={16}/> Post a request</button><button type="button" className="soko-sell-button" onClick={() => { resetListingForm(); setShowListingForm(true) }}><Plus size={16}/> Sell an item</button></div></div>
        <div className="soko-view-tabs"><button type="button" className={activeTab === 'browse' ? 'active' : ''} onClick={() => setActiveTab('browse')}>Browse marketplace</button><button type="button" onClick={() => document.getElementById('soko-services')?.scrollIntoView({behavior:'smooth'})}>Businesses & services</button><button type="button" className={activeTab === 'mine' ? 'active' : ''} onClick={() => setActiveTab('mine')}>My listings <span>{myListings.length}</span></button><button type="button" className={activeTab === 'requests' ? 'active' : ''} onClick={() => setActiveTab('requests')}>Buyer requests <span>{buyerRequests.length}</span></button><button type="button" className={activeTab === 'my-requests' ? 'active' : ''} onClick={() => setActiveTab('my-requests')}>My requests <span>{myRequests.length}</span></button></div>
        {requestNotice && <div className="soko-success-notice"><CheckCircle2 size={16}/>{requestNotice}<button type="button" onClick={() => setRequestNotice('')} aria-label="Dismiss">×</button></div>}
        {requestError && !showRequestForm && <p className="soko-error" role="alert">{requestError}</p>}
        {listingNotice && <div className="soko-success-notice"><CheckCircle2 size={16}/>{listingNotice}<button type="button" onClick={() => setListingNotice('')} aria-label="Dismiss">×</button></div>}
        {listingError && !showListingForm && <p className="soko-error" role="alert">{listingError}</p>}
        {activeTab === 'my-requests' ? <div className="soko-request-list">{myRequests.length ? myRequests.map(item => <article className="soko-request-card" key={item.id}><div className="soko-request-main"><div className="soko-request-topline"><span className="soko-listing-category">{item.category}</span><small className={`soko-status soko-status-${item.status}`}>{item.status}</small></div><h3>{item.title}</h3><p>{item.description || 'No extra details provided.'}</p><div className="soko-request-meta"><span><MapPin size={13}/> {item.location}</span><span>{timeAgo(item.created_at)}</span></div></div><div className="soko-request-actions">{item.status === 'open' && <button type="button" onClick={() => void changeBuyerRequestStatus(item, 'fulfilled')}>Mark fulfilled</button>}{item.status === 'open' && <button type="button" onClick={() => void changeBuyerRequestStatus(item, 'closed')}>Close request</button>}{item.status !== 'open' && <button type="button" onClick={() => void changeBuyerRequestStatus(item, 'open')}>Reopen</button>}<button type="button" className="danger" onClick={() => void deleteBuyerRequest(item)}><Trash2 size={14}/> Delete</button></div></article>) : <div className="soko-empty-state"><div className="soko-empty-icon"><MessageCircle size={25}/></div><h3>You haven't posted a request yet</h3><p>Tell the Chuka community what you need and interested sellers can contact you directly on WhatsApp.</p><button type="button" className="soko-sell-button" onClick={() => { resetRequestForm(); setShowRequestForm(true) }}><Plus size={16}/> Post your first request</button></div>}</div> : activeTab === 'requests' ? <div className="soko-request-list">{buyerRequests.filter(item => !query.trim() || [item.title,item.description,item.category,item.location,item.buyer_name].join(' ').toLowerCase().includes(query.trim().toLowerCase())).length ? buyerRequests.filter(item => !query.trim() || [item.title,item.description,item.category,item.location,item.buyer_name].join(' ').toLowerCase().includes(query.trim().toLowerCase())).map(item => <article className="soko-request-card" key={item.id}><div className="soko-request-main"><div className="soko-request-topline"><span className="soko-listing-category">{item.category}</span><small className="soko-status soko-status-active">Open request</small></div><h3>{item.title}</h3><p>{item.description || 'The student has not added extra details.'}</p><div className="soko-request-meta"><span><MapPin size={13}/> {item.location}</span><span>By {item.buyer_name}</span><span>{timeAgo(item.created_at)}</span></div></div>{item.buyer_id !== user.uid && <div className="soko-contact-actions"><a className="soko-contact-icon whatsapp" data-tooltip="WhatsApp" href={`https://wa.me/${item.buyer_whatsapp}?text=${encodeURIComponent(`Hi ${item.buyer_name}, I saw your "${item.title}" request on Chuka Soko. I may be able to help. Is it still needed?`)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${item.buyer_name}`} title="WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.66 15l-1.1 4.02 4.12-1.08A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.08-1.12l-.29-.17-2.44.64.65-2.38-.19-.31A8 8 0 1 1 12 20Zm4.39-5.99c-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.01-.37-1.92-1.18-.71-.63-1.19-1.41-1.33-1.65-.14-.24-.01-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.47-.4-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.4 1.37.51.58.18 1.1.16 1.51.1.46-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z"/></svg></a><a className="soko-contact-icon call" data-tooltip="Call" href={`tel:${item.buyer_phone}`} aria-label={`Call ${item.buyer_name}`} title="Call"><Phone size={20}/></a></div>}</article>) : <div className="soko-empty-state"><div className="soko-empty-icon"><MessageCircle size={25}/></div><h3>No open requests found</h3><p>When students post what they need, their requests will appear here.</p></div>}</div> : activeTab === 'mine' ? <div className="soko-my-listings">{myListings.length ? myListings.map(item => <article className="soko-my-listing" key={item.id}><div className="soko-my-listing-thumb">{item.image_url ? <img src={item.image_url} alt=""/> : <ShoppingBag size={24}/>}</div><div className="soko-my-listing-main"><strong>{item.title}</strong><span>{item.category} · {money(item.price_kes)}</span><small className={`soko-status soko-status-${item.status}`}>{item.status}</small></div><div className="soko-my-listing-actions"><button type="button" onClick={() => startEditListing(item)} aria-label={`Edit ${item.title}`}><Pencil size={15}/></button>{item.status === 'active' ? <button type="button" onClick={() => void changeListingStatus(item,'paused')} aria-label={`Pause ${item.title}`}><Pause size={15}/></button> : <button type="button" onClick={() => void changeListingStatus(item,'active')} aria-label={`Activate ${item.title}`}><Play size={15}/></button>}{item.status !== 'sold' && <button type="button" onClick={() => void changeListingStatus(item,'sold')} aria-label={`Mark ${item.title} as sold`}><Check size={15}/></button>}<button type="button" className="danger" onClick={() => void deleteListing(item)} aria-label={`Delete ${item.title}`}><Trash2 size={15}/></button></div></article>) : <div className="soko-empty-state"><div className="soko-empty-icon"><Store size={25}/></div><h3>You haven't listed anything yet</h3><p>Post your first product or service and let other Chuka students find it.</p><button type="button" className="soko-sell-button" onClick={() => { resetListingForm(); setShowListingForm(true) }}><Plus size={16}/> Create your first listing</button></div>}</div> : <>
        <div className="soko-quick-searches" aria-label="Popular searches"><span>Popular:</span>{["Phones","Laptops","Bedsitters","Laundry","Printing","Food","Books"].map(term=><button type="button" key={term} onClick={()=>{setQuery(term);setCategory("All items")}}>{term}</button>)}</div>
        <div className="soko-category-strip" aria-label="Marketplace categories">
          {CATEGORIES.map(item => <button type="button" key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        <div className="soko-filter-row" aria-label="Filter products">
          <label><MapPin size={14}/><input aria-label="Filter by location" value={locationFilter} onChange={event=>setLocationFilter(event.target.value)} placeholder="Filter by area"/></label>
          <select aria-label="Filter by price" value={priceFilter} onChange={event=>setPriceFilter(event.target.value)}><option value="any">Any price</option><option value="under-500">Under KSh 500</option><option value="500-2000">KSh 500–2,000</option><option value="over-2000">Above KSh 2,000</option><option value="on-request">Price on request</option></select>
          <select aria-label="Sort products" value={sortOrder} onChange={event=>setSortOrder(event.target.value as 'newest'|'price-low'|'price-high')}><option value="newest">Newest first</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select>
          {(locationFilter||priceFilter!=='any'||sortOrder!=='newest')&&<button type="button" onClick={()=>{setLocationFilter('');setPriceFilter('any');setSortOrder('newest')}}>Reset filters</button>}
        </div>
        <div className="soko-results-line"><span><SlidersHorizontal size={15}/> {visibleListings.length} {visibleListings.length === 1 ? 'listing' : 'listings'} {category !== 'All items' ? `in ${category}` : 'available'}</span><span>{sortOrder==='newest'?'Newest first':sortOrder==='price-low'?'Lowest price first':'Highest price first'}</span></div>
        {listingsLoading ? <div className="soko-empty-state"><span className="soko-spinner"/><h3>Loading listings…</h3><p>Finding the latest items around Chuka.</p></div> : listingsError ? <div className="soko-empty-state soko-load-error"><h3>We couldn't load the marketplace</h3><p>{listingsError}</p><button type="button" className="soko-secondary-button" onClick={() => setReady(false)}>Check your details and retry</button></div> : visibleListings.length ? <div className="soko-listing-grid">
          {visibleListings.map(item => <article className="soko-listing-card" key={item.id} onClick={() => setSelected(item)} tabIndex={0} onKeyDown={event => { if (event.key === 'Enter') setSelected(item) }}>
            <div className="soko-listing-image">{item.image_url ? <img src={item.image_url} alt={item.title} loading="lazy"/> : <div className="soko-image-placeholder"><ShoppingBag size={34}/><span>{item.category}</span></div>}<span className="soko-condition">{item.item_condition}</span></div>
            <div className="soko-listing-info"><span className="soko-listing-category">{item.category}</span><h3>{item.title}</h3><strong className="soko-listing-price">{money(item.price_kes)}</strong><div className="soko-listing-meta"><span><MapPin size={13}/> {item.location}</span><span>{timeAgo(item.created_at)}</span></div><div className="soko-seller-line"><span className="soko-seller-name">{item.seller_name}</span><span className="soko-view-details">View details <ArrowRight size={13}/></span></div></div>
          </article>)}
        </div> : <div className="soko-empty-state"><div className="soko-empty-icon"><ShoppingBag size={26}/></div><h3>{query || category !== 'All items' ? 'No matching listings yet' : 'The marketplace is ready for its first listings'}</h3><p>{query || category !== 'All items' ? 'Try another search or choose a different category.' : 'New products and services posted by Chuka students will appear here. Check back soon.'}</p>{(query || category !== 'All items') && <button type="button" className="soko-secondary-button" onClick={() => { setQuery(''); setCategory('All items'); setLocationFilter(''); setPriceFilter('any'); setSortOrder('newest') }}>Clear filters</button>}</div>}
        </>}
      </section>
      <SokoServices user={user} phone={phone} whatsapp={whatsapp} searchQuery={query}/>
      {showRequestForm && <div className="soko-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !requestSaving) resetRequestForm() }}><section className="soko-create-modal" role="dialog" aria-modal="true" aria-label="Post a buyer request"><button type="button" className="soko-modal-close" onClick={resetRequestForm} aria-label="Close form"><X size={20}/></button><div className="soko-create-heading"><span className="soko-eyebrow">BUYER REQUESTS</span><h2>What do you need?</h2><p>Describe what you are looking for. Interested sellers can contact you directly on WhatsApp.</p></div><form className="soko-listing-form" onSubmit={event => void saveBuyerRequest(event)}><label>What are you looking for?<input value={requestTitle} onChange={event => setRequestTitle(event.target.value)} minLength={3} maxLength={120} placeholder="e.g. Looking for a second-hand laptop" required/></label><label>Category<select value={requestCategory} onChange={event => setRequestCategory(event.target.value)}>{CATEGORIES.filter(value => value !== 'All items').map(value => <option key={value}>{value}</option>)}</select></label><label>Details<textarea value={requestDescription} onChange={event => setRequestDescription(event.target.value)} maxLength={2000} rows={4} placeholder="Add preferred specifications, size, budget or other useful details."/></label><label>Where do you need it?<input value={requestLocation} onChange={event => setRequestLocation(event.target.value)} maxLength={100} placeholder="e.g. Ndagani, Chuka"/></label>{requestError && <p className="soko-error" role="alert">{requestError}</p>}<small className="soko-form-note">Your first 5 requests are free per phone number. From request 6 onward, each request costs KSh 20 through Paystack. A request is published only after payment is confirmed.</small><button className="soko-primary-button" type="submit" disabled={requestSaving}>{requestSaving ? 'Posting request…' : 'Publish request'} <ArrowRight size={17}/></button><small className="soko-form-note">Your saved Soko WhatsApp number will be visible to students who view this request. Requests automatically expire after 30 days.</small></form></section></div>}
      {showListingForm && <div className="soko-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !listingSaving) resetListingForm() }}><section className="soko-create-modal" role="dialog" aria-modal="true" aria-label={editingListing ? 'Edit listing' : 'Create listing'}><button type="button" className="soko-modal-close" onClick={resetListingForm} aria-label="Close form"><X size={20}/></button><div className="soko-create-heading"><span className="soko-eyebrow">SELL ON CHUKA SOKO</span><h2>{editingListing ? 'Edit your listing' : 'Create a listing'}</h2><p>Share a product or service with the Chuka community.</p></div><form className="soko-listing-form" onSubmit={event => void saveListing(event)}><label>Listing title<input value={listingTitle} onChange={event => setListingTitle(event.target.value)} minLength={3} maxLength={120} placeholder="e.g. HP laptop, size 8 sneakers" required/></label><div className="soko-form-two"><label>Category<select value={listingCategory} onChange={event => setListingCategory(event.target.value)}>{CATEGORIES.filter(value => value !== 'All items').map(value => <option key={value}>{value}</option>)}</select></label><label>Condition<select value={listingCondition} onChange={event => setListingCondition(event.target.value)}>{['New','Like New','Good','Fair','Service'].map(value => <option key={value}>{value}</option>)}</select></label></div><div className="soko-form-two"><label>Price (KSh)<input type="number" min={editingListing ? 0 : 1} step="0.01" required={!editingListing} disabled={Boolean(editingListing)} value={listingPrice} onChange={event => setListingPrice(event.target.value)} placeholder="Enter your selling price"/>{!editingListing && <small>Free to publish. Leave the price blank if buyers should contact you for a quote.</small>}{editingListing && <small>Price is locked after publishing. Delete and repost if you need to change it.</small>}</label><label>Location<input value={listingLocation} onChange={event => setListingLocation(event.target.value)} maxLength={100} placeholder="e.g. Ndagani, Chuka"/></label></div><label>Description<textarea value={listingDescription} onChange={event => setListingDescription(event.target.value)} maxLength={2000} rows={4} placeholder="Describe the item, its features and how buyers can collect it."/></label><label className="soko-image-picker"><span><ImagePlus size={19}/> Product photo <small>JPG, PNG or WebP · max 5 MB</small></span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const picked = event.target.files?.[0] || null; setListingImage(picked); if (picked) setListingImagePreview(URL.createObjectURL(picked)) }}/></label>{listingImagePreview && <img className="soko-form-image-preview" src={listingImagePreview} alt="Listing preview"/>}{listingError && <p className="soko-error" role="alert">{listingError}</p>}<button className="soko-primary-button" type="submit" disabled={listingSaving}>{listingSaving ? 'Saving listing…' : editingListing ? 'Save changes' : 'Publish listing'} <ArrowRight size={17}/></button><small className="soko-form-note">Publishing product listings is free. Buyers contact you directly by WhatsApp or phone.</small></form></section></div>}
      {selected && <div className="soko-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null) }}><section className="soko-listing-modal" role="dialog" aria-modal="true" aria-label={selected.title}><button type="button" className="soko-modal-close" onClick={() => setSelected(null)} aria-label="Close details"><X size={20}/></button>{selected.image_url ? <img className="soko-modal-image" src={selected.image_url} alt={selected.title}/> : <div className="soko-modal-placeholder"><ShoppingBag size={42}/></div>}<div className="soko-modal-content"><span className="soko-listing-category">{selected.category} · {selected.item_condition}</span><h2>{selected.title}</h2><strong className="soko-modal-price">{money(selected.price_kes)}</strong><p>{selected.description || 'The seller has not added a description.'}</p><div className="soko-modal-facts"><span><MapPin size={15}/> {selected.location}</span><span>Posted {timeAgo(selected.created_at)}</span><span>Seller: {selected.seller_name}</span></div><div className="soko-contact-actions soko-seller-contact-actions"><a className="soko-contact-icon whatsapp" data-tooltip="WhatsApp" href={`https://wa.me/${selected.seller_whatsapp}?text=${encodeURIComponent(`Hi ${selected.seller_name}, I saw your "${selected.title}" listing on Chuka Soko. Is it still available? Please share more details.`)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${selected.seller_name}`} title="WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.66 15l-1.1 4.02 4.12-1.08A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.08-1.12l-.29-.17-2.44.64.65-2.38-.19-.31A8 8 0 1 1 12 20Zm4.39-5.99c-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.01-.37-1.92-1.18-.71-.63-1.19-1.41-1.33-1.65-.14-.24-.01-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.47-.4-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.4 1.37.51.58.18 1.1.16 1.51.1.46-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z"/></svg></a><a className="soko-contact-icon call" data-tooltip="Call" href={`tel:${selected.seller_phone || selected.seller_whatsapp}`} aria-label={`Call ${selected.seller_name}`} title="Call"><Phone size={20}/></a></div></div></section></div>}
    </>}

    <footer className="soko-footer"><img src={`${BASE}soko-logo.svg`} alt="Chuka Soko"/><span>Powered by Chuka Comrades · Chuka, Kenya</span><a href="#/my-class">Back to Chuka Comrades</a></footer>
  </main>
}
