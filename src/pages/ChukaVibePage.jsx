import { useCallback, useEffect, useMemo, useState } from 'react'
import { Compass, Heart, Home, ImagePlus, MessageCircle, Play, Plus, Search, Send, UserRound, Video, X } from 'lucide-react'
import './ChukaVibe.css'

const POST_TYPES = ['video', 'photo', 'text']

// Inclusive cultural-community directory; self-description remains available.
const KENYAN_COMMUNITIES = [
  'Abasuba', 'Aembu (Embu)', 'Aembu-Mbeere', 'Aweer (Boni)', 'Bajuni',
  'Banyarwanda', 'Borana', 'Burji', 'Daasanach (Dasenach)', 'Dahalo',
  'Duruma', 'Gabra', 'Gikuyu (Kikuyu)', 'Gosha', 'Ilchamus (Njemps)',
  'Kalenjin', 'Kamba (Akamba)', 'Kauma', 'Kipsigis', 'Kisii (Abagusii)',
  'Kuria', 'Luo', 'Maasai', 'Makonde', 'Maragoli', 'Meru', 'Mijikenda',
  'Mbeere', 'Nandi', 'Nubi', 'Ogiek', 'Orma', 'Pokomo', 'Pokot',
  'Pemba', 'Rendille', 'Sakuye', 'Samburu', 'Sengwer', 'Shona',
  'Somali', 'Suba', 'Swahili', 'Taita', 'Taveta', 'Teso (Iteso)',
  'Tharaka', 'Turkana', 'Waata', 'Walwana (Wamakotee)',
  'Yaaku (Mukogodo)', 'Kenyan Arab', 'Kenyan Asian',
  'Kenyan European', 'Konso', 'Elmolo', 'Rundi', 'Washirazi', 'Wapemba', 'Tswaka', 'Vumba', 'Ndebele', 'Pare', 'Other / not listed'
]
const COMMUNITY_SUBGROUPS = [
  'Abakayo', 'Abanyala', 'Abanyole', 'Abatsotso', 'Bukusu', 'Idakho',
  'Isukha', 'Kabras', 'Kisa', 'Marachi', 'Marama', 'Samia', 'Tachoni',
  'Tiriki', 'Wanga', 'Chonyi', 'Digo', 'Giriama', 'Jibana', 'Kambe',
  'Kauma', 'Rabai', 'Ribe', 'Arror', 'Bong’omek', 'Cherangany',
  'Endo', 'Keiyo', 'Marakwet', 'Nandi', 'Sabaot', 'Terik', 'Tugen',
  'Endorois', 'Other / self-describe'
]

function ChukaVibePage({ user, profile, supabase }) {
  const [showLaunchScreen, setShowLaunchScreen] = useState(true)
  const [tab, setTab] = useState('vibe')
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [caption, setCaption] = useState('')
  const [file, setFile] = useState(null)
  const [posting, setPosting] = useState(false)
  const [query, setQuery] = useState('')
  const [liked, setLiked] = useState(() => new Set())
  const [communitySetupOpen, setCommunitySetupOpen] = useState(false)
  const [communitySaving, setCommunitySaving] = useState(false)
  const [communityName, setCommunityName] = useState('')
  const [subcommunityName, setSubcommunityName] = useState('')
  const [customCommunity, setCustomCommunity] = useState('')
  const [communityError, setCommunityError] = useState('')

  // Cultural identity is sensitive: the profile is owner-only under RLS and is
  // never copied into public posts or creator profile content.
  useEffect(() => {
    let active = true
    async function loadCommunityProfile() {
      if (!user?.uid || !supabase) return
      const { data, error: profileError } = await supabase
        .from('chuka_vibe_profiles')
        .select('community_name, subcommunity_name')
        .eq('user_id', user.uid)
        .maybeSingle()
      if (!active) return
      if (profileError) {
        setCommunityError('Community setup is temporarily unavailable. Please try again later.')
        setCommunitySetupOpen(true)
      } else if (data?.community_name) {
        setCommunityName(data.community_name)
        setSubcommunityName(data.subcommunity_name || '')
      } else {
        setCommunitySetupOpen(true)
      }
    }
    loadCommunityProfile()
    return () => { active = false }
  }, [user?.uid, supabase])

  async function saveCommunityProfile(event) {
    event.preventDefault()
    if (!user?.uid || !supabase) return
    const selectedCommunity = communityName === 'Other / not listed' ? customCommunity.trim() : communityName.trim()
    if (!selectedCommunity) {
      setCommunityError('Choose your community or enter its name.')
      return
    }
    setCommunitySaving(true)
    setCommunityError('')
    const { error: saveError } = await supabase.from('chuka_vibe_profiles').upsert({
      user_id: user.uid,
      community_name: selectedCommunity,
      subcommunity_name: subcommunityName.trim() || null,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' })
    if (saveError) setCommunityError('We could not save your community. Please try again.')
    else setCommunitySetupOpen(false)
    setCommunitySaving(false)
  }

  const loadPosts = useCallback(async () => {
    if (!supabase) { setLoading(false); setError('Chuka Vibe is not connected to Supabase yet.'); return }
    setLoading(true)
    setError('')
    const { data, error: loadError } = await supabase
      .from('chuka_vibe_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(40)
    if (loadError) setError(loadError.message)
    else setPosts(data || [])
    setLoading(false)
  }, [supabase])

  useEffect(() => { loadPosts() }, [loadPosts])

  useEffect(() => {
    const launchTimer = window.setTimeout(() => setShowLaunchScreen(false), 2800)
    return () => window.clearTimeout(launchTimer)
  }, [])

  const visiblePosts = useMemo(() => {
    let result = posts
    if (tab === 'profile') result = result.filter(post => post.author_id === user?.uid)
    if (tab === 'discover' && query.trim()) {
      const term = query.trim().toLowerCase()
      result = result.filter(post => `${post.caption || ''} ${post.author_name || ''}`.toLowerCase().includes(term))
    }
    return result
  }, [posts, tab, query, user])

  async function publishPost(event) {
    event.preventDefault()
    setNotice('')
    setError('')
    if (!user || !supabase) { setError('Sign in before creating a post.'); return }
    if (!caption.trim() && !file) { setError('Add a caption, photo or video first.'); return }
    if (file && !POST_TYPES.includes(file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'photo' : '')) {
      setError('Choose an image or video file.'); return
    }
    if (file && file.size > 100 * 1024 * 1024) { setError('Please keep uploads below 100 MB for now.'); return }
    setPosting(true)
    try {
      let mediaUrl = ''
      let mediaPath = ''
      const postType = file ? (file.type.startsWith('video/') ? 'video' : 'photo') : 'text'
      if (file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
        mediaPath = `${user.uid}/${Date.now()}-${safeName}`
        const { error: uploadError } = await supabase.storage.from('chuka-vibe').upload(mediaPath, file, { contentType: file.type, upsert: false })
        if (uploadError) throw uploadError
        mediaUrl = supabase.storage.from('chuka-vibe').getPublicUrl(mediaPath).data.publicUrl
      }
      const { error: insertError } = await supabase.from('chuka_vibe_posts').insert({
        author_id: user.uid,
        author_name: profile?.full_name || user.displayName || user.email?.split('@')[0] || 'Chuka student',
        author_avatar_url: user.photoURL || '',
        post_type: postType,
        caption: caption.trim(),
        media_url: mediaUrl,
        media_path: mediaPath
      })
      if (insertError) throw insertError
      setCaption('')
      setFile(null)
      setTab('vibe')
      setNotice('Your post is live on Chuka Vibe.')
      await loadPosts()
    } catch (err) {
      setError(err?.message || 'We could not publish your post.')
    } finally { setPosting(false) }
  }

  function toggleLike(postId) {
    setLiked(current => {
      const next = new Set(current)
      if (next.has(postId)) next.delete(postId)
      else next.add(postId)
      return next
    })
  }

  const navItems = [
    { id: 'vibe', label: 'Vibe', Icon: Home },
    { id: 'discover', label: 'Discover', Icon: Compass },
    { id: 'create', label: 'Create', Icon: Plus },
    { id: 'inbox', label: 'Inbox', Icon: MessageCircle },
    { id: 'profile', label: 'Profile', Icon: UserRound }
  ]

  return (
    <section className="chuka-vibe">
      {showLaunchScreen && <div className="vibe-launch-screen" role="status" aria-label="Opening Chuka Vibe">
        <img className="vibe-launch-logo" src={`${import.meta.env.BASE_URL}chukavibe.jpeg`} alt="Chuka Vibe"/>
        <div className="vibe-launch-footer"><span>from</span><strong>CHUKA COMRADES</strong></div>
      </div>}
      {user?.uid && communitySetupOpen && <div className="vibe-community-overlay" role="dialog" aria-modal="true" aria-labelledby="vibe-community-title">
        <form className="vibe-community-card" onSubmit={saveCommunityProfile}>
          <div className="vibe-community-brand"><img src={import.meta.env.BASE_URL + 'chukavibe.jpeg'} alt="" /></div>
          <span className="vibe-kicker">WELCOME TO YOUR COMMUNITY</span>
          <h1 id="vibe-community-title">Find your people</h1>
          <p>Choose the cultural community you identify with. This helps us shape community spaces, discovery and future community chats.</p>
          <label htmlFor="vibe-community-select">Your community</label>
          <input id="vibe-community-select" list="vibe-community-options" value={communityName} onChange={event => setCommunityName(event.target.value)} placeholder="Search or choose a community" autoComplete="off" />
          <datalist id="vibe-community-options">{KENYAN_COMMUNITIES.map(name => <option key={name} value={name} />)}</datalist>
          {communityName === 'Other / not listed' && <><label htmlFor="vibe-community-custom">Community name</label><input id="vibe-community-custom" value={customCommunity} onChange={event => setCustomCommunity(event.target.value)} placeholder="Enter your community" maxLength={80}/></>}
          <label htmlFor="vibe-community-subgroup">Sub-community (optional)</label>
          <input id="vibe-community-subgroup" list="vibe-community-subgroups" value={subcommunityName} onChange={event => setSubcommunityName(event.target.value)} placeholder="Choose or enter a sub-community" maxLength={80}/>
          <datalist id="vibe-community-subgroups">{COMMUNITY_SUBGROUPS.map(name => <option key={name} value={name} />)}</datalist>
          <small className="vibe-community-privacy">Your choice is private by default. It will not appear on your public profile or posts. You can change it later.</small>
          {communityError && <p className="vibe-error" role="alert">{communityError}</p>}
          <button className="vibe-publish" type="submit" disabled={communitySaving}>{communitySaving ? 'Saving…' : 'Save and continue'}</button>
          <button className="vibe-community-skip" type="button" onClick={() => setCommunitySetupOpen(false)}>Skip for now</button>
        </form>
      </div>}
      <header className="vibe-header">
        <a className="vibe-wordmark" href="#/chat"><span className="vibe-mark"><Play size={16} fill="currentColor"/></span><span>CHUKA <b>VIBE</b></span></a>
        <span className="vibe-campus-tag">YOUR CAMPUS. YOUR PEOPLE.</span>
        <button className="vibe-search-button" type="button" onClick={() => setTab('discover')} aria-label="Search Chuka Vibe"><Search size={19}/></button>
      </header>

      <nav className="vibe-mobile-nav" aria-label="Chuka Vibe navigation">
        {navItems.map(({ id, label, Icon }) => <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon size={19}/><span>{label}</span></button>)}
      </nav>

      <div className="vibe-content">
        <aside className="vibe-rail">
          {navItems.map(({ id, label, Icon }) => <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon size={20}/><span>{label}</span></button>)}
          <div className="vibe-rail-note"><strong>Chuka Vibe</strong><span>Campus moments, stories and talent — all in one place.</span></div>
        </aside>

        <main className="vibe-main">
          {tab === 'discover' && <div className="vibe-discover-head"><div><span className="vibe-kicker">FIND YOUR PEOPLE</span><h1>Discover</h1></div><label className="vibe-discover-search"><Search size={18}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search creators, captions and topics"/></label></div>}
          {tab === 'create' && <section className="vibe-composer"><span className="vibe-kicker">SHARE A MOMENT</span><h1>Create a post</h1><p>Post a campus video, photo or a thought.</p>
            <form onSubmit={publishPost}>
              <textarea value={caption} onChange={event => setCaption(event.target.value)} placeholder="What's happening around campus?" rows={4}/>
              <label className="vibe-upload"><ImagePlus size={22}/><span>{file ? file.name : 'Add a photo or video'}</span><small>Image or video · Max 100 MB</small><input type="file" accept="image/*,video/*" onChange={event => setFile(event.target.files?.[0] || null)}/></label>
              {file && <button className="vibe-clear-file" type="button" onClick={() => setFile(null)}><X size={15}/> Remove attachment</button>}
              {error && <p className="vibe-error" role="alert">{error}</p>}
              <button className="vibe-publish" type="submit" disabled={posting}>{posting ? 'Publishing…' : 'Publish post'} <Send size={16}/></button>
            </form>
          </section>}
          {tab === 'inbox' && <section className="vibe-inbox-empty"><span className="vibe-empty-icon"><MessageCircle size={28}/></span><span className="vibe-kicker">YOUR CONVERSATIONS</span><h1>Inbox</h1><p>Private messages and crew conversations belong here. The current repository has a Chat navigation link, but no working chat page or messaging tables yet. We’ll build this without mixing private messages into the public Vibe feed.</p></section>}
          {tab === 'profile' && <div className="vibe-profile-head"><span className="vibe-avatar">{(profile?.full_name || user?.displayName || 'C').charAt(0).toUpperCase()}</span><div><span className="vibe-kicker">YOUR CREATOR SPACE</span><h1>{profile?.full_name || user?.displayName || 'Chuka student'}</h1><p>{visiblePosts.length} posts on Chuka Vibe</p><button type="button" className="vibe-community-edit" onClick={() => setCommunitySetupOpen(true)}>Edit community preference</button></div></div>}
          {tab === 'vibe' && <div className="vibe-feed-head"><div><span className="vibe-kicker">THE CAMPUS FEED</span><h1>Chuka Vibe</h1><p>See what your campus is talking about.</p></div><button type="button" onClick={() => setTab('create')}><Plus size={17}/> Create</button></div>}
          {notice && <p className="vibe-notice" role="status">{notice}</p>}
          {tab !== 'create' && tab !== 'inbox' && <div className="vibe-post-list">
            {loading ? <div className="vibe-feed-state">Loading campus posts…</div> : error ? <div className="vibe-feed-state vibe-error">{error}<button type="button" onClick={loadPosts}>Try again</button></div> : visiblePosts.length === 0 ? <div className="vibe-feed-state"><span className="vibe-empty-icon"><Video size={28}/></span><h2>{tab === 'profile' ? 'Your creator page is ready' : 'The first campus vibe starts here'}</h2><p>{tab === 'profile' ? 'Your posts will appear here.' : 'Be the first to share a video, photo or campus moment.'}</p><button type="button" onClick={() => setTab('create')}>Create the first post <Plus size={16}/></button></div> : visiblePosts.map(post => <article className={post.post_type === 'video' ? 'vibe-post vibe-video-post' : 'vibe-post'} key={post.id}>
              <div className="vibe-post-author"><span className="vibe-post-avatar">{(post.author_name || 'C').charAt(0).toUpperCase()}</span><div><strong>{post.author_name || 'Chuka student'}</strong><small>{new Date(post.created_at).toLocaleString()}</small></div><span className="vibe-post-tag">{post.post_type}</span></div>
              {post.caption && <p className="vibe-caption">{post.caption}</p>}
              {post.media_url && post.post_type === 'video' && <video className="vibe-media" src={post.media_url} controls playsInline preload="metadata"/>}
              {post.media_url && post.post_type === 'photo' && <img className="vibe-media" src={post.media_url} alt={post.caption || 'Chuka Vibe post'}/>}
              <div className="vibe-post-actions"><button type="button" className={liked.has(post.id) ? 'liked' : ''} onClick={() => toggleLike(post.id)}><Heart size={19} fill={liked.has(post.id) ? 'currentColor' : 'none'}/> {liked.has(post.id) ? 'Liked' : 'Like'}</button><span>Chuka Comrades</span></div>
            </article>)}
          </div>}
        </main>
        <aside className="vibe-right-rail"><div className="vibe-campus-card"><span className="vibe-kicker">MADE FOR CHUKA</span><h3>Campus life, in motion.</h3><p>Discover student talent, funny moments, campus stories and the people behind them.</p></div><div className="vibe-guidelines"><strong>Keep the vibe good</strong><p>Share respectfully. Don’t post private information or content without permission.</p></div></aside>
      </div>
    </section>
  )
}

export default ChukaVibePage
