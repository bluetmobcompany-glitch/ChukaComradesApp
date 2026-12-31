import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CalendarDays, Check, ChevronRight, Compass, Crown, FileText, Filter, ImagePlus, LockKeyhole, MessageCircle, Plus, Search, Send, ShieldCheck, Sparkles, ThumbsUp, Users, Video, X } from 'lucide-react'
import { supabase, supabaseReady } from '../lib/supabase.js'
import './Clubs.css'

const CATEGORIES = ['All','Academic','Technology','Sports','Religious','Cultural','Social','Environment','Entrepreneurship','Arts & Media','Other']
const EMPTY_FORM = { name:'', acronym:'', category:'Academic', description:'', purpose:'', campus_location:'Chuka University', contact_email:'', contact_whatsapp:'', joining_method:'instant', membership_fee_type:'free', membership_fee_kes:'', visibility:'public' }
const money = value => new Intl.NumberFormat('en-KE',{style:'currency',currency:'KES',maximumFractionDigits:0}).format(Number(value||0))
const slugify = value => value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')

export default function ClubsPage({ user, student }) {
  const [tab,setTab] = useState('discover')
  const [clubs,setClubs] = useState([])
  const [myMemberships,setMyMemberships] = useState([])
  const [myClubs,setMyClubs] = useState([])
  const [selected,setSelected] = useState(null)
  const [search,setSearch] = useState('')
  const [category,setCategory] = useState('All')
  const [showRegister,setShowRegister] = useState(false)
  const [form,setForm] = useState(EMPTY_FORM)
  const [logoFile,setLogoFile] = useState(null)
  const [logoPreview,setLogoPreview] = useState('')
  const [loading,setLoading] = useState(true)
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [applications,setApplications] = useState([])
  const [members,setMembers] = useState([])\n  const [posts,setPosts] = useState([])\n  const [postDraft,setPostDraft] = useState('')\n  const [postType,setPostType] = useState('post')\n  const [mediaUrl,setMediaUrl] = useState('')\n  const [mediaType,setMediaType] = useState('image')\n  const [commentDrafts,setCommentDrafts] = useState({})\n  const [comments,setComments] = useState({})\n  const [myReactions,setMyReactions] = useState({})

  const refresh = async () => {
    if (!supabaseReady || !supabase) { setLoading(false); return }
    setLoading(true); setError('')
    try {
      const [{data:publicClubs,error:clubError},{data:owned,error:ownedError},{data:memberships,error:membershipError}] = await Promise.all([
        supabase.from('clubs').select('*').eq('status','active').order('created_at',{ascending:false}),
        user ? supabase.from('clubs').select('*').eq('owner_id',user.uid).order('created_at',{ascending:false}) : Promise.resolve({data:[],error:null}),
        user ? supabase.from('club_memberships').select('*,clubs(id,name,acronym,category,logo_url,subscription_expires_at)').eq('student_id',user.uid) : Promise.resolve({data:[],error:null})
      ])
      if (clubError) throw clubError
      if (ownedError) throw ownedError
      if (membershipError) throw membershipError
      setClubs(publicClubs||[])
      setMyClubs(owned||[])
      setMyMemberships(memberships||[])
    } catch (e) { setError(e.message||'Could not load clubs.') }
    finally { setLoading(false) }
  }

  useEffect(()=>{ refresh() },[user?.uid])
  useEffect(()=>{
    if(!logoFile){setLogoPreview('');return}
    const preview=URL.createObjectURL(logoFile)
    setLogoPreview(preview)
    return ()=>URL.revokeObjectURL(preview)
  },[logoFile])
  useEffect(()=>{
    const params=new URLSearchParams(window.location.search)
    const reference=params.get('reference')||params.get('trxref')
    if(params.get('club_payment')!=='1'||!reference||!user||!supabase) return
    let active=true
    const finish=async()=>{
      try{
        const action=reference.startsWith('clubs-reg-')?'verify_registration':'verify_renewal'
        const {data,error:e}=await supabase.functions.invoke('chuka-clubs-payments',{body:{action,reference}})
        if(e) throw e
        if(!data?.success) throw new Error(data?.error||'Payment confirmation is still pending.')
        if(!active)return
        window.history.replaceState({},document.title,window.location.pathname+'#/clubs')
        setNotice(action==='verify_registration'?'Payment confirmed. Your club profile is now active.':'Payment confirmed. Club management access has been restored.')
        await refresh()
      }catch(e){
        if(!active)return
        setError((e.message||'Payment confirmation failed.')+' Do not pay again if Paystack already charged you.')
      }
    }
    finish()
    return ()=>{active=false}
  },[user?.uid])


  const filtered = useMemo(()=>clubs.filter(c=>
    (category==='All'||c.category===category) &&
    [c.name,c.acronym,c.description,c.category].join(' ').toLowerCase().includes(search.toLowerCase())
  ),[clubs,category,search])

  const update = (key,value)=>setForm(current=>({...current,[key]:value}))

  async function registerClub(event) {
    event.preventDefault()
    if (!user) { setError('Sign in to Chuka Comrades before registering a club.'); return }
    if (!student?.full_name || !student?.registration_number) { setError('Complete your student profile before registering a club.'); return }
    if (!supabaseReady || !supabase) { setError('The club service is not configured yet.'); return }
    setSaving(true); setError('')
    try {
      const slug=slugify(form.name)
      let logo_path=null
      if(logoFile){
        const extension=logoFile.type==='image/png'?'png':logoFile.type==='image/webp'?'webp':'jpg'
        logo_path=`${user.uid}/clubs/${slug}-${crypto.randomUUID()}.${extension}`
        const {error:uploadError}=await supabase.storage.from('club-logos').upload(logo_path,logoFile,{cacheControl:'3600',contentType:logoFile.type,upsert:false})
        if(uploadError) throw new Error(`Logo upload failed: ${uploadError.message}`)
      }
      const payload = {...form, logo_path, membership_fee_kes:form.membership_fee_type==='paid'?Number(form.membership_fee_kes):0, slug}
      const {data,error:invokeError}=await supabase.functions.invoke('chuka-clubs-payments',{body:{action:'initialize_registration',club:payload}})
      if (invokeError) throw invokeError
      if (!data?.authorization_url) throw new Error(data?.error||'Could not start club registration payment.')
      window.location.assign(data.authorization_url)
    } catch(e) { setError(e.message||'Registration could not be started.') }
    finally { setSaving(false) }
  }

  async function joinClub(club) {
    if (!user) { setError('Sign in to join a club.'); return }
    if (!club) return
    setSaving(true); setError(''); setNotice('')
    try {
      if (club.joining_method==='instant' || club.visibility==='public') {
        const {error:e}=await supabase.from('club_memberships').insert({club_id:club.id,student_id:user.uid,status:'active'})
        if(e&&e.code!=='23505') throw e
        setNotice('You are now a member of this club.')
      } else {
        const {error:e}=await supabase.from('club_membership_applications').insert({club_id:club.id,student_id:user.uid,status:'pending'})
        if(e&&e.code!=='23505') throw e
        setNotice('Your membership application has been submitted.')
      }
      await refresh()
    } catch(e) { setError(e.message||'Could not complete your membership request.') }
    finally { setSaving(false) }
  }

  async function loadClubPosts(club) {\n    if(!supabase||!club?.id)return\n    const {data,error:e}=await supabase.from('club_posts').select('*').eq('club_id',club.id).order('pinned',{ascending:false}).order('created_at',{ascending:false})\n    if(e){setError(e.message);return}\n    setPosts(data||[])\n    const ids=(data||[]).map(p=>p.id)\n    if(ids.length){const [{data:rows},{data:likes}]=await Promise.all([supabase.from('club_post_comments').select('*').in('post_id',ids).order('created_at'),supabase.from('club_post_reactions').select('*').in('post_id',ids)]);const grouped={};(rows||[]).forEach(row=>(grouped[row.post_id]??=[]).push(row));setComments(grouped);const mine={};(likes||[]).forEach(row=>{if(row.student_id===user?.uid)mine[row.post_id]=true});setMyReactions(mine);setPosts((data||[]).map(post=>({...post,_reactionCount:(likes||[]).filter(l=>l.post_id===post.id).length,_myReaction:mine[post.id]})))}else{setComments({});setPosts(data||[]);setMyReactions({})}\n  }\n\n  async function publishPost(event){\n    event.preventDefault();if(!user||!selected)return\n    if(!myMemberships.some(m=>m.club_id===selected.id&&m.status==='active')&&!myClubs.some(c=>c.id===selected.id)){setError('Join this club before posting.');return}\n    setSaving(true);setError('')\n    try{const {error:e}=await supabase.from('club_posts').insert({club_id:selected.id,author_id:user.uid,post_type:postType,body:postDraft.trim(),media_url:mediaUrl.trim()||null,media_type:mediaUrl.trim()?mediaType:null})\n      if(e)throw e;setPostDraft('');setMediaUrl('');setPostType('post');await loadClubPosts(selected)}catch(e){setError(e.message||'Post could not be published.')}finally{setSaving(false)}\n  }\n\n  async function toggleReaction(post){\n    if(!user)return setError('Sign in to react to posts.')\n    const mine=myReactions[post.id]\n    try{if(mine){const {error:e}=await supabase.from('club_post_reactions').delete().eq('post_id',post.id).eq('student_id',user.uid);if(e)throw e}else{const {error:e}=await supabase.from('club_post_reactions').insert({post_id:post.id,club_id:selected.id,student_id:user.uid,reaction:'like'});if(e&&e.code!=='23505')throw e}await loadClubPosts(selected)}catch(e){setError(e.message)}\n  }\n\n  async function addComment(post){\n    const body=(commentDrafts[post.id]||'').trim();if(!body||!user)return\n    try{const {error:e}=await supabase.from('club_post_comments').insert({post_id:post.id,club_id:selected.id,author_id:user.uid,body});if(e)throw e;setCommentDrafts(v=>({...v,[post.id]:''}));await loadClubPosts(selected)}catch(e){setError(e.message)}\n  }\n\n  async function openManagement(club) {
    setSelected(club); setTab('manage'); setNotice(''); setError('')
    if (!user) return
    const [{data:apps},{data:people}] = await Promise.all([
      supabase.from('club_membership_applications').select('*').eq('club_id',club.id).order('created_at',{ascending:false}),
      supabase.from('club_memberships').select('*').eq('club_id',club.id).order('joined_at',{ascending:false})
    ])
    setApplications(apps||[]); setMembers(people||[])
  }

  async function reviewApplication(application, approved) {
    if (!selected || !user) return
    setSaving(true); setError('')
    try {
      const {data,error:e}=await supabase.functions.invoke('chuka-clubs-payments',{body:{action:'review_application',application_id:application.id,approved}})
      if(e) throw e
      if(!data?.success) throw new Error(data?.error||'Could not review this application.')
      await openManagement(selected)
    } catch(e) { setError(e.message||'Could not review this application.') }
    finally { setSaving(false) }
  }

  const activeMemberships=myMemberships.filter(m=>m.status==='active')
  const isExpired=club=>!club.subscription_expires_at || new Date(club.subscription_expires_at)<=new Date()
  const myManaged=[...myClubs,...myMemberships.filter(m=>m.clubs?.id).map(m=>m.clubs)].filter((c,i,a)=>a.findIndex(x=>x.id===c.id)===i)

  return <div className="clubs-page">
    <header className="clubs-header">
      <a href="#home" className="clubs-back"><ArrowLeft size={17}/> Chuka Comrades</a>
      <div className="clubs-brand"><span className="clubs-brand-mark"><Users size={21}/></span><span><b>CHUKA</b><strong>CLUBS</strong></span></div>
      <button className="clubs-register-top" onClick={()=>{setShowRegister(true);setError('')}}><Plus size={17}/> Register a club</button>
    </header>
    <main className="clubs-main">
      <section className="clubs-hero">
        <div className="clubs-hero-copy"><span className="clubs-eyebrow"><Sparkles size={14}/> FIND YOUR PEOPLE</span><h1>Find your <em>crew.</em><br/>Build something together.</h1><p>Discover student clubs, meet people who share your interests, and make your time at Chuka count.</p><div className="clubs-hero-stats"><span><Users size={17}/><b>{clubs.length}</b> clubs</span><span><Compass size={17}/> One campus. Many communities.</span></div></div>
        <div className="clubs-hero-art" aria-hidden="true"><div className="clubs-orbit clubs-orbit-one"/><div className="clubs-orbit clubs-orbit-two"/><div className="clubs-hero-core"><Users size={48}/></div><span className="clubs-float clubs-float-a">⚡ Tech</span><span className="clubs-float clubs-float-b">⚽ Sports</span><span className="clubs-float clubs-float-c">🎨 Creative</span></div>
      </section>
      <nav className="clubs-tabs"><button className={tab==='discover'?'active':''} onClick={()=>setTab('discover')}><Compass size={16}/> Discover clubs</button><button className={tab==='my'?'active':''} onClick={()=>setTab('my')}><Users size={16}/> My clubs <span>{activeMemberships.length+myClubs.length}</span></button>{selected&&<button className={tab==='manage'?'active':''} onClick={()=>setTab('manage')}><Crown size={16}/> Club workspace</button>}</nav>
      {error&&<div className="clubs-alert error">{error}</div>}{notice&&<div className="clubs-alert success">{notice}</div>}
      {tab==='discover'&&<section className="clubs-discovery">
        <div className="clubs-section-heading"><div><span className="clubs-eyebrow">THE CAMPUS COMMUNITY</span><h2>Explore clubs</h2><p>Find a community that feels like yours.</p></div><span className="clubs-result-count">{filtered.length} communities</span></div>
        <div className="clubs-filters"><label className="clubs-search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search clubs, interests, or activities…"/></label><label className="clubs-category"><Filter size={16}/><select value={category} onChange={e=>setCategory(e.target.value)}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label></div>
        {loading?<div className="clubs-empty"><span className="clubs-spinner"/><p>Finding campus communities…</p></div>:filtered.length===0?<div className="clubs-empty"><Users size={34}/><h3>No clubs found yet</h3><p>Be the first to start a community at Chuka.</p><button onClick={()=>setShowRegister(true)}>Register the first club <ChevronRight size={16}/></button></div>:<div className="clubs-grid">{filtered.map(club=><article className="clubs-card" key={club.id}><div className="clubs-card-top"><span className="clubs-card-icon">{club.logo_url?<img src={club.logo_url} alt=""/>:<Users size={25}/>}</span><span className="clubs-card-category">{club.category}</span></div><h3>{club.name}</h3>{club.acronym&&<span className="clubs-acronym">{club.acronym}</span>}<p>{club.description}</p><div className="clubs-card-meta"><span><Users size={14}/>{club.joining_method==='instant'?'Instant join':'Apply to join'}</span><span>{club.membership_fee_type==='free'?'Free membership':money(club.membership_fee_kes)}</span></div><div className="clubs-card-actions"><button className="clubs-view" onClick={()=>{setSelected(club);setTab('club');loadClubPosts(club)}}>View club <ChevronRight size={15}/></button><button className="clubs-join" disabled={saving} onClick={()=>joinClub(club)}>{club.joining_method==='instant'?'Join club':'Apply'}</button></div></article>)}</div>}
      </section>}
      {tab==='my'&&<section className="clubs-discovery"><div className="clubs-section-heading"><div><span className="clubs-eyebrow">YOUR COMMUNITIES</span><h2>My clubs</h2><p>Your memberships and clubs you manage.</p></div></div><div className="clubs-grid">{myManaged.map(club=><article className="clubs-card" key={club.id}><div className="clubs-card-top"><span className="clubs-card-icon">{club.logo_url?<img src={club.logo_url} alt=""/>:<Users size={25}/>}</span><span className="clubs-card-category">{myClubs.some(c=>c.id===club.id)?'Club owner':'Member'}</span></div><h3>{club.name}</h3><p>{club.category}</p><button className="clubs-view" onClick={()=>setSelected(club);setTab('club');loadClubPosts(club)}>Open club <ChevronRight size={15}/></button></article>)}</div>{myManaged.length===0&&<div className="clubs-empty"><Users size={34}/><h3>Your club journey starts here</h3><p>Join a club or register one of your own.</p></div>}</section>}
      {tab==='manage'&&selected&&<section className="clubs-workspace"><div className="clubs-workspace-head"><div><span className="clubs-eyebrow">CLUB WORKSPACE</span><h2>{selected.name}</h2><p>Manage your community and keep members connected.</p></div><span className='clubs-status'>Free club</span></div><div className="clubs-workspace-grid"><article><Users size={20}/><b>{members.length}</b><span>Members</span></article><article><FileText size={20}/><b>{applications.length}</b><span>Applications</span></article><article><CalendarDays size={20}/><b>0</b><span>Upcoming events</span></article></div><div className="clubs-workspace-columns"><section className="clubs-panel"><h3>Membership applications</h3>{applications.length===0?<p className="clubs-muted">No pending applications.</p>:applications.map(a=><div className="clubs-application" key={a.id}><span><b>Student application</b><small>{new Date(a.created_at).toLocaleDateString()}</small></span><div><button disabled={saving} onClick={()=>reviewApplication(a,true)}><Check size={15}/> Approve</button><button disabled={saving} onClick={()=>reviewApplication(a,false)}><X size={15}/> Decline</button></div></div>)}</section><section className="clubs-panel"><h3>Members</h3>{members.length===0?<p className="clubs-muted">Your member directory will appear here.</p>:members.map(m=><div className="clubs-member" key={m.id}><span className="clubs-member-avatar">{(m.student_id||'S').slice(0,1).toUpperCase()}</span><span><b>Chuka student</b><small>{m.status}</small></span></div>)}</section></div></section>}
    </main>
    {selected&&tab==='club'&&<div className="clubs-modal-backdrop" onClick={()=>{setSelected(null);setTab('discover')}}><section className="clubs-modal clubs-detail-modal clubs-community-modal" onClick={e=>e.stopPropagation()}><button className="clubs-modal-close" onClick={()=>{setSelected(null);setTab('discover')}}><X size={18}/></button><div className="clubs-community-cover"><div className="clubs-card-icon">{selected.logo_url?<img src={selected.logo_url} alt=""/>:<Users size={25}/>}</div><span className="clubs-card-category">{selected.category} · {selected.visibility==='private'?'Private club':'Public club'}</span><h2>{selected.name}</h2><p>{selected.description}</p><div className="clubs-card-meta"><span>{selected.visibility==='private'?'Membership by approval':'Anyone can join'}</span><span>Free membership</span></div><div className="clubs-community-actions"><button className="clubs-join" onClick={()=>joinClub(selected)}>{myMemberships.some(m=>m.club_id===selected.id&&m.status==='active')||myClubs.some(c=>c.id===selected.id)?'Joined':'Join club'}</button>{myClubs.some(c=>c.id===selected.id)&&<button className="clubs-view" onClick={()=>openManagement(selected)}>Manage club</button>}</div></div><div className="clubs-community-tabs"><b>Discussion</b><span>About</span><span>Events</span><span>Members</span></div>{(myMemberships.some(m=>m.club_id===selected.id&&m.status==='active')||myClubs.some(c=>c.id===selected.id))&&<form className="clubs-post-composer" onSubmit={publishPost}><select value={postType} onChange={e=>setPostType(e.target.value)}><option value="post">Post</option><option value="question">Ask a question</option><option value="poll">Create a poll</option><option value="announcement">Announcement</option></select><textarea value={postDraft} onChange={e=>setPostDraft(e.target.value)} required maxLength="5000" placeholder="Share something with the club…"/>{postType==='poll'&&<input className='clubs-poll-options' placeholder='Poll options separated by commas (e.g. Monday, Tuesday, Friday)'/>}<div className="clubs-post-tools"><input value={mediaUrl} onChange={e=>setMediaUrl(e.target.value)} placeholder="Optional photo or video URL"/><select value={mediaType} onChange={e=>setMediaType(e.target.value)}><option value="image">Photo</option><option value="video">Video</option></select><button className="clubs-submit" disabled={saving||!postDraft.trim()}><Send size={15}/> Publish</button></div></form>}{posts.length===0?<div className="clubs-empty"><MessageCircle size={30}/><h3>No discussions yet</h3><p>Start the first conversation in this club.</p></div>:posts.map(post=><article className="clubs-feed-post" key={post.id}><div className="clubs-feed-post-head"><span className="clubs-member-avatar">{(post.author_id||'S').slice(0,1).toUpperCase()}</span><div><b>Chuka student</b><small>{post.post_type} · {new Date(post.created_at).toLocaleString()}</small></div></div><p>{post.body}</p>{post.media_url&&<a href={post.media_url} target="_blank" rel="noreferrer">{post.media_type==='video'?'Open video':'View photo'}</a>}<div className="clubs-feed-actions"><button className={myReactions[post.id]?'liked':''} onClick={()=>toggleReaction(post)}><ThumbsUp size={15}/> {myReactions[post.id]?'Liked':'Like'}</button><span>{post._reactionCount||0} likes · {(comments[post.id]||[]).length} comments</span></div><div className="clubs-feed-comments">{(comments[post.id]||[]).map(comment=><p key={comment.id}><b>Student</b> {comment.body}</p>)}<form onSubmit={e=>{e.preventDefault();addComment(post)}}><input value={commentDrafts[post.id]||''} onChange={e=>setCommentDrafts(v=>({...v,[post.id]:e.target.value}))} placeholder="Write a comment…"/><button><Send size={14}/></button></form></div></article>)}</section></div>}
    {showRegister&&<div className="clubs-modal-backdrop" onClick={()=>!saving&&setShowRegister(false)}><section className="clubs-modal clubs-register-modal" onClick={e=>e.stopPropagation()}><button className="clubs-modal-close" onClick={()=>setShowRegister(false)}><X size={18}/></button><span className="clubs-eyebrow">START A COMMUNITY</span><h2>Register your club</h2><p className="clubs-muted">Create your own club page. Your founder membership and management tools are included for free.</p><form onSubmit={registerClub}><div className="clubs-form-grid"><label>Club name<input required minLength="3" maxLength="100" value={form.name} onChange={e=>update('name',e.target.value)}/></label><label>Acronym (optional)<input maxLength="20" value={form.acronym} onChange={e=>update('acronym',e.target.value)}/></label><label>Category<select value={form.category} onChange={e=>update('category',e.target.value)}>{CATEGORIES.slice(1).map(c=><option key={c}>{c}</option>)}</select></label><label>Campus location<input value={form.campus_location} onChange={e=>update('campus_location',e.target.value)}/></label></div><div className="clubs-logo-upload"><label>Club logo (optional)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(!file){setLogoFile(null);return}if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2*1024*1024){setError('Choose a PNG, JPG or WEBP logo up to 2 MB.');e.target.value='';setLogoFile(null);return}setError('');setLogoFile(file)}}/></label>{logoPreview&&<div className="clubs-logo-preview"><img src={logoPreview} alt="Club logo preview"/><span>{logoFile?.name}</span><button type="button" onClick={()=>setLogoFile(null)}>Remove</button></div>}<small>PNG, JPG or WEBP · Maximum 2 MB. This logo appears on your public club profile.</small></div><label>Description<textarea required minLength="20" maxLength="2500" value={form.description} onChange={e=>update('description',e.target.value)} placeholder="What is your club about?"/></label><label>Purpose and objectives<textarea maxLength="1500" value={form.purpose} onChange={e=>update('purpose',e.target.value)}/></label><div className="clubs-form-grid"><label>Contact email<input type="email" value={form.contact_email} onChange={e=>update('contact_email',e.target.value)}/></label><label>WhatsApp number<input value={form.contact_whatsapp} onChange={e=>update('contact_whatsapp',e.target.value)} placeholder="2547…"/></label></div><div className="clubs-choice-row"><label>Joining method<select value={form.joining_method} onChange={e=>update('joining_method',e.target.value)}><option value="instant">Instant join</option><option value="approval">Request approval</option></select></label><label>Club visibility<select value={form.visibility} onChange={e=>update('visibility',e.target.value)}><option value="public">Public — anyone can join instantly</option><option value="private">Private — request to join</option></select></label></div><div className="clubs-free-note"><b>Completely free</b><span>Creating, managing and joining clubs costs nothing. No activation fees or subscriptions.</span></div><button className="clubs-submit" type="submit" disabled={saving}>{saving?'Creating your club…':<>Create free club <ChevronRight size={17}/></>}</button></form></section></div>}
  </div>
}
