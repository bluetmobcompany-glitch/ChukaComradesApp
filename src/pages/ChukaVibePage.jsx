import { useCallback, useEffect, useRef, useState } from 'react'
import { Heart, ImagePlus, MessageCircle, Search, Send, UserRound, X, Users, UserCircle2, Compass, PlusSquare, Vote, BarChart3, Plus, CheckCircle2 } from 'lucide-react'
import './ChukaVibe.css'

const KENYAN_COMMUNITIES = ['Abasuba','Aembu (Embu)','Aembu-Mbeere','Aweer (Boni)','Bajuni','Banyarwanda','Borana','Burji','Daasanach (Dasenach)','Dahalo','Duruma','Gabra','Gikuyu (Kikuyu)','Gosha','Ilchamus (Njemps)','Kalenjin','Kamba (Akamba)','Kauma','Kipsigis','Kisii (Abagusii)','Kuria','Luo','Maasai','Makonde','Maragoli','Meru','Mijikenda','Mbeere','Nandi','Nubi','Ogiek','Orma','Pokomo','Pokot','Pemba','Rendille','Sakuye','Samburu','Sengwer','Shona','Somali','Suba','Swahili','Taita','Taveta','Teso (Iteso)','Tharaka','Turkana','Waata','Walwana (Wamakotee)','Yaaku (Mukogodo)','Kenyan Arab','Kenyan Asian','Kenyan European','Other / not listed']
const COMMUNITY_SUBGROUPS = ['Abakayo','Abanyala','Abanyole','Abatsotso','Bukusu','Idakho','Isukha','Kabras','Kisa','Marachi','Marama','Samia','Tachoni','Tiriki','Wanga','Chonyi','Digo','Giriama','Jibana','Kambe','Kauma','Rabai','Ribe','Arror','Bong’omek','Cherangany','Endo','Keiyo','Marakwet','Nandi','Sabaot','Terik','Tugen','Endorois','Other / self-describe']
const USERNAME_RE = /^[a-z0-9_]{3,20}$/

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
  const [liked, setLiked] = useState(() => new Set())
  const [username, setUsername] = useState('')
  const [usernameInput, setUsernameInput] = useState('')
  const [usernameOpen, setUsernameOpen] = useState(false)
  const [usernameSaving, setUsernameSaving] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [communitySetupOpen, setCommunitySetupOpen] = useState(false)
  const [communitySaving, setCommunitySaving] = useState(false)
  const [communityName, setCommunityName] = useState('')
  const [subcommunityName, setSubcommunityName] = useState('')
  const [customCommunity, setCustomCommunity] = useState('')
  const [communityError, setCommunityError] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [replyStyle, setReplyStyle] = useState('facebook')
  const [expandedComments, setExpandedComments] = useState(() => new Set())
  const [likeCounts, setLikeCounts] = useState({})
  const [conversations, setConversations] = useState([])
  const [activeConversation, setActiveConversation] = useState(null)
  const [privateMessages, setPrivateMessages] = useState([])
  const [privateLoading, setPrivateLoading] = useState(false)
  const [privateError, setPrivateError] = useState('')
  const [usernameSearch, setUsernameSearch] = useState('')
  const [usernameResults, setUsernameResults] = useState([])
  const [privateDraft, setPrivateDraft] = useState('')
  const [privateFile, setPrivateFile] = useState(null)
  const [privateSending, setPrivateSending] = useState(false)
  const [polls, setPolls] = useState([])
  const [pollResults, setPollResults] = useState({})
  const [myPollVotes, setMyPollVotes] = useState({})
  const [pollLoading, setPollLoading] = useState(false)
  const [pollError, setPollError] = useState('')
  const [pollNotice, setPollNotice] = useState('')
  const [pollDraftOpen, setPollDraftOpen] = useState(false)
  const [pollQuestion, setPollQuestion] = useState('')
  const [pollOptions, setPollOptions] = useState(['', '', ''])
  const [pollSaving, setPollSaving] = useState(false)
  const composerRef = useRef(null)
  const bottomRef = useRef(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setShowLaunchScreen(false), 2800)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    let active = true
    async function loadIdentity() {
      if (!user?.uid || !supabase) return
      const { data: identity, error: identityError } = await supabase.from('chuka_vibe_usernames').select('username').eq('user_id', user.uid).maybeSingle()
      if (!active) return
      if (identityError) {
        setUsernameError('Username setup is not available yet. Please try again later.')
        setUsernameOpen(true)
      } else if (identity?.username) {
        setUsername(identity.username)
        setUsernameInput(identity.username)
      } else {
        setUsernameOpen(true)
      }
      const { data: community, error: communityLoadError } = await supabase.from('chuka_vibe_profiles').select('community_name, subcommunity_name').eq('user_id', user.uid).maybeSingle()
      if (!active) return
      if (communityLoadError) {
        setCommunityError('Community setup is temporarily unavailable.')
      } else if (community?.community_name) {
        setCommunityName(community.community_name)
        setSubcommunityName(community.subcommunity_name || '')
      } else {
        setCommunitySetupOpen(true)
      }
    }
    loadIdentity()
    return () => { active = false }
  }, [user?.uid, supabase])

  async function saveUsername(event) {
    event.preventDefault()
    const value = usernameInput.trim().replace(/^@/, '').toLowerCase()
    if (!USERNAME_RE.test(value)) {
      setUsernameError('Use 3–20 characters: lowercase letters, numbers or underscores.')
      return
    }
    if (!user?.uid || !supabase) return
    setUsernameSaving(true)
    setUsernameError('')
    const { error: saveError } = await supabase.from('chuka_vibe_usernames').upsert({ user_id: user.uid, username: value, display_name: profile?.full_name || user.displayName || 'Chuka student', avatar_url: user.photoURL || '', updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (saveError) setUsernameError(saveError.code === '23505' ? 'That username is already taken. Try another one.' : 'We could not save your username. Please try again.')
    else { setUsername(value); setUsernameOpen(false); setNotice('Your Chuka Vibe username is ready.') }
    setUsernameSaving(false)
  }

  async function saveCommunityProfile(event) {
    event.preventDefault()
    if (!user?.uid || !supabase) return
    const selected = communityName === 'Other / not listed' ? customCommunity.trim() : communityName.trim()
    if (!selected) { setCommunityError('Choose your community or enter its name.'); return }
    setCommunitySaving(true)
    setCommunityError('')
    const { error: saveError } = await supabase.from('chuka_vibe_profiles').upsert({ user_id: user.uid, community_name: selected, subcommunity_name: subcommunityName.trim() || null, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (saveError) setCommunityError('We could not save your community. Please try again.')
    else setCommunitySetupOpen(false)
    setCommunitySaving(false)
  }

  const loadPosts = useCallback(async () => {
    if (!supabase) { setLoading(false); setError('Chuka Vibe is not connected to Supabase.'); return }
    setLoading(true)
    setError('')
    const { data, error: loadError } = await supabase.from('chuka_vibe_posts').select('*').order('created_at', { ascending: false }).limit(100)
    if (loadError) setError(loadError.message)
    else {
      setPosts([...(data || [])].reverse())
      const ids = (data || []).map(post => post.id)
      if (ids.length) {
        const { data: reactions } = await supabase.from('chuka_vibe_likes').select('post_id,user_id').in('post_id', ids)
        const counts = {}
        const mine = new Set()
        ;(reactions || []).forEach(row => {
          counts[row.post_id] = (counts[row.post_id] || 0) + 1
          if (row.user_id === user?.uid) mine.add(row.post_id)
        })
        setLikeCounts(counts)
        setLiked(mine)
      } else {
        setLikeCounts({})
        setLiked(new Set())
      }
    }
    setLoading(false)
  }, [supabase, user?.uid])

  useEffect(() => { loadPosts() }, [loadPosts])

  const loadPolls = useCallback(async () => {
    if (!supabase) return
    setPollLoading(true)
    setPollError('')
    const { data: pollRows, error: pollLoadError } = await supabase.from('chuka_vibe_polls').select('*').order('created_at', { ascending: false }).limit(30)
    if (pollLoadError) {
      setPollError('Polls are temporarily unavailable. Please try again.')
      setPollLoading(false)
      return
    }
    const ids = (pollRows || []).map(poll => poll.id)
    setPolls(pollRows || [])
    if (ids.length) {
      const [{ data: counts }, { data: mine }] = await Promise.all([
        supabase.from('chuka_vibe_poll_results').select('poll_id,option_index,vote_count').in('poll_id', ids),
        user?.uid ? supabase.from('chuka_vibe_poll_votes').select('poll_id,option_index').eq('voter_id', user.uid).in('poll_id', ids) : Promise.resolve({ data: [] })
      ])
      const resultMap = {}
      ;(counts || []).forEach(row => { resultMap[row.poll_id] ||= {}; resultMap[row.poll_id][row.option_index] = Number(row.vote_count) })
      setPollResults(resultMap)
      setMyPollVotes(Object.fromEntries((mine || []).map(row => [row.poll_id, row.option_index])))
    } else { setPollResults({}); setMyPollVotes({}) }
    setPollLoading(false)
  }, [supabase, user?.uid])

  useEffect(() => { loadPolls() }, [loadPolls])

  async function castPollVote(poll, optionIndex) {
    if (!user?.uid || !supabase) { setPollError('Sign in to participate in polls.'); return }
    setPollError(''); setPollNotice('')
    const previous = myPollVotes[poll.id]
    setMyPollVotes(current => ({ ...current, [poll.id]: optionIndex }))
    const { error: voteError } = await supabase.from('chuka_vibe_poll_votes').upsert(
      { poll_id: poll.id, voter_id: user.uid, option_index: optionIndex },
      { onConflict: 'poll_id,voter_id' }
    )
    if (voteError) {
      setMyPollVotes(current => { const next = { ...current }; if (previous === undefined) delete next[poll.id]; else next[poll.id] = previous; return next })
      setPollError('Your vote could not be saved. Please try again.')
    } else {
      setPollNotice('Your response has been recorded. You can change your choice while the poll is open.')
      await loadPolls()
    }
  }

  async function createVibePoll(event) {
    event.preventDefault()
    if (!user?.uid || !supabase || !username) { setUsernameOpen(true); return }
    const question = pollQuestion.trim()
    const options = pollOptions.map(option => option.trim()).filter(Boolean)
    if (question.length < 8 || options.length < 2 || options.length > 6 || options.some(option => option.length > 80)) {
      setPollError('Enter a question and between 2 and 6 options (up to 80 characters each).')
      return
    }
    setPollSaving(true); setPollError(''); setPollNotice('')
    const { error: createError } = await supabase.from('chuka_vibe_polls').insert({
      creator_id: user.uid, creator_name: username, question, options, context_label: 'Student community poll'
    })
    if (createError) setPollError('We could not publish your poll. Please try again.')
    else {
      setPollQuestion(''); setPollOptions(['', '', '']); setPollDraftOpen(false)
      setPollNotice('Your poll is now live.')
      await loadPolls()
    }
    setPollSaving(false)
  }
  useEffect(() => {
    if (!supabase) return undefined
    const channel = supabase.channel('chuka-vibe-public-chat')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chuka_vibe_posts' }, payload => {
        setPosts(current => current.some(item => item.id === payload.new.id) ? current : [...current, payload.new].slice(-100))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chuka_vibe_likes' }, payload => {
        const row = payload.new?.post_id ? payload.new : payload.old
        if (!row?.post_id) return
        setLikeCounts(current => ({ ...current, [row.post_id]: Math.max(0, (current[row.post_id] || 0) + (payload.eventType === 'INSERT' ? 1 : -1)) }))
        if (row.user_id === user?.uid) setLiked(current => { const next = new Set(current); payload.eventType === 'INSERT' ? next.add(row.post_id) : next.delete(row.post_id); return next })
      }).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [supabase, user?.uid])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [posts.length, tab])

  const visiblePosts = tab === 'profile' ? posts.filter(post => post.author_id === user?.uid) : posts

  async function publishPost(event) {
    event.preventDefault()
    if (!user?.uid || !username || !supabase) { setUsernameOpen(true); return }
    if (!caption.trim() && !file) return
    if (file && file.size > 100 * 1024 * 1024) { setError('Please keep uploads below 100 MB.'); return }
    setPosting(true)
    setError('')
    try {
      let mediaUrl = ''
      let mediaPath = ''
      const postType = file ? (file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'photo' : '') : 'text'
      if (!postType) throw new Error('Choose an image or video file.')
      if (file) {
        mediaPath = `${user.uid}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`
        const { error: uploadError } = await supabase.storage.from('chuka-vibe').upload(mediaPath, file, { contentType: file.type, upsert: false })
        if (uploadError) throw uploadError
        mediaUrl = supabase.storage.from('chuka-vibe').getPublicUrl(mediaPath).data.publicUrl
      }
      const { error: insertError } = await supabase.from('chuka_vibe_posts').insert({
        author_id: user.uid, author_name: username, author_avatar_url: user.photoURL || '',
        post_type: postType, caption: caption.trim(), media_url: mediaUrl, media_path: mediaPath, reply_to_id: replyTo?.id || null
      })
      if (insertError) throw insertError
      setCaption(''); setFile(null); setReplyTo(null); setTab('vibe')
      setNotice('Your post has been shared.')
    } catch (err) { setError(err?.message || 'We could not send your message.') }
    finally { setPosting(false) }
  }

  async function toggleLike(id) {
    if (!user?.uid || !username || !supabase) { setUsernameOpen(true); return }
    const alreadyLiked = liked.has(id)
    setLiked(current => { const next = new Set(current); alreadyLiked ? next.delete(id) : next.add(id); return next })
    setLikeCounts(current => ({ ...current, [id]: Math.max(0, (current[id] || 0) + (alreadyLiked ? -1 : 1)) }))
    const result = alreadyLiked
      ? await supabase.from('chuka_vibe_likes').delete().eq('post_id', id).eq('user_id', user.uid)
      : await supabase.from('chuka_vibe_likes').insert({ post_id: id, user_id: user.uid })
    if (result.error) {
      setLiked(current => { const next = new Set(current); alreadyLiked ? next.add(id) : next.delete(id); return next })
      setLikeCounts(current => ({ ...current, [id]: Math.max(0, (current[id] || 0) + (alreadyLiked ? 1 : -1)) }))
      setError('Your reaction could not be saved. Please try again.')
    }
  }
  function startReply(post) {
    setReplyTo(post)
    setCaption('')
    composerRef.current?.focus()
  }

  const loadConversations = useCallback(async () => {
    if (!supabase || !user?.uid) return
    setPrivateLoading(true)
    setPrivateError('')
    const { data: rows, error: listError } = await supabase.from('chuka_vibe_conversations')
      .select('id,user_a_id,user_b_id')
      .or(`user_a_id.eq.${user.uid},user_b_id.eq.${user.uid}`)
      .order('created_at', { ascending: false })
    if (listError) {
      setPrivateError('Could not load your private chats. Please check your connection.')
      setPrivateLoading(false)
      return
    }
    const peerIds = (rows || []).map(row => row.user_a_id === user.uid ? row.user_b_id : row.user_a_id)
    let identityMap = {}
    if (peerIds.length) {
      const { data: identities } = await supabase.from('chuka_vibe_usernames').select('user_id,username,display_name,avatar_url').in('user_id', peerIds)
      identityMap = Object.fromEntries((identities || []).map(identity => [identity.user_id, identity]))
    }
    setConversations((rows || []).map(row => {
      const peerId = row.user_a_id === user.uid ? row.user_b_id : row.user_a_id
      return { ...row, peer_id: peerId, peer: identityMap[peerId] || { username: 'chuka_student', display_name: 'Chuka student' } }
    }))
    setPrivateLoading(false)
  }, [supabase, user?.uid])

  useEffect(() => {
    if (tab === 'inbox') loadConversations()
  }, [tab, loadConversations])

  useEffect(() => {
    if (!supabase || !activeConversation?.id) return undefined
    let mounted = true
    async function loadPrivateMessages() {
      setPrivateLoading(true)
      const { data, error: messageError } = await supabase.from('chuka_vibe_messages')
        .select('id,conversation_id,sender_id,body,media_path,media_type,created_at')
        .eq('conversation_id', activeConversation.id)
        .order('created_at', { ascending: true }).limit(250)
      if (!mounted) return
      if (messageError) setPrivateError('Could not load this conversation.')
      else {
        const hydrated = await Promise.all((data || []).map(async message => {
          if (!message.media_path) return { ...message, media_url: '' }
          const { data: signed } = await supabase.storage.from('chuka-vibe-private').createSignedUrl(message.media_path, 3600)
          return { ...message, media_url: signed?.signedUrl || '' }
        }))
        setPrivateMessages(hydrated)
      }
      setPrivateLoading(false)
    }
    loadPrivateMessages()
    const channel = supabase.channel(`chuka-vibe-dm-${activeConversation.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chuka_vibe_messages', filter: `conversation_id=eq.${activeConversation.id}` }, async payload => {
        const message = payload.new
        if (message.media_path) {
          const { data: signed } = await supabase.storage.from('chuka-vibe-private').createSignedUrl(message.media_path, 3600)
          message.media_url = signed?.signedUrl || ''
        }
        setPrivateMessages(current => current.some(item => item.id === message.id) ? current : [...current, message])
      }).subscribe()
    return () => { mounted = false; supabase.removeChannel(channel) }
  }, [supabase, activeConversation?.id])

  async function searchPrivateUsers(event) {
    event?.preventDefault()
    const term = usernameSearch.trim().replace(/^@/, '').toLowerCase()
    if (!term || !supabase) { setUsernameResults([]); return }
    const { data, error: searchError } = await supabase.from('chuka_vibe_usernames')
      .select('user_id,username,display_name,avatar_url')
      .ilike('username', `%${term}%`).limit(12)
    if (searchError) setPrivateError('Could not search usernames right now.')
    else setUsernameResults((data || []).filter(item => item.user_id !== user?.uid))
  }

  async function openPrivateChat(identity) {
    if (!user?.uid || !username || !supabase || !identity?.user_id) { setUsernameOpen(true); return }
    const [userA, userB] = [user.uid, identity.user_id].sort()
    const { error: createError } = await supabase.from('chuka_vibe_conversations')
      .upsert({ user_a_id: userA, user_b_id: userB }, { onConflict: 'user_a_id,user_b_id', ignoreDuplicates: true })
    if (createError) { setPrivateError('Could not start this private chat.'); return }
    const { data: conversation, error: findError } = await supabase.from('chuka_vibe_conversations')
      .select('id,user_a_id,user_b_id').eq('user_a_id', userA).eq('user_b_id', userB).single()
    if (findError) { setPrivateError('Could not open this conversation.'); return }
    setActiveConversation({ ...conversation, peer_id: identity.user_id, peer: identity })
    setPrivateMessages([])
    setUsernameResults([])
    setUsernameSearch('')
    await loadConversations()
  }

  async function sendPrivateMessage(event) {
    event.preventDefault()
    const body = privateDraft.trim()
    if ((!body && !privateFile) || !activeConversation || !user?.uid || !supabase) return
    setPrivateSending(true)
    setPrivateError('')
    try {
      let mediaUrl = ''
      let mediaType = ''
      let mediaPath = ''
      if (privateFile) {
        if (privateFile.size > 100 * 1024 * 1024) throw new Error('Please keep uploads below 100 MB.')
        if (!privateFile.type.startsWith('image/') && !privateFile.type.startsWith('video/')) throw new Error('Choose an image or video.')
        mediaPath = `${activeConversation.id}/${user.uid}/${Date.now()}-${privateFile.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`
        const { error: uploadError } = await supabase.storage.from('chuka-vibe-private').upload(mediaPath, privateFile, { contentType: privateFile.type, upsert: false })
        if (uploadError) throw uploadError
        const { data: signed } = await supabase.storage.from('chuka-vibe-private').createSignedUrl(mediaPath, 3600)
        mediaUrl = signed?.signedUrl || ''
        mediaType = privateFile.type.startsWith('video/') ? 'video' : 'photo'
      }
      const { data, error: sendError } = await supabase.from('chuka_vibe_messages')
        .insert({ conversation_id: activeConversation.id, sender_id: user.uid, body, media_url: '', media_path: mediaPath, media_type: mediaType })
        .select('id,conversation_id,sender_id,body,media_path,media_type,created_at').single()
      if (sendError) throw sendError
      setPrivateMessages(current => current.some(message => message.id === data.id) ? current : [...current, { ...data, media_url: mediaUrl }])
      setPrivateDraft(''); setPrivateFile(null)
    } catch (err) { setPrivateError(err?.message || 'Message could not be sent. Please try again.') }
    setPrivateSending(false)
  }

  const navItems = [
    { id: 'vibe', label: 'Public', Icon: Compass },
    { id: 'inbox', label: 'Private', Icon: MessageCircle },
    { id: 'communities', label: 'Community', Icon: Users }
  ]
  const ownName = profile?.full_name || user?.displayName || 'Chuka student'

  return <section className="chuka-vibe vibe-whatsapp">
    {showLaunchScreen && <div className="vibe-launch-screen" role="status" aria-label="Opening Chuka Vibe"><img className="vibe-launch-logo" src={`${import.meta.env.BASE_URL}chukavibe.jpeg`} alt="Chuka Vibe" fetchPriority="high" decoding="async"/><div className="vibe-launch-footer"><span>from</span><strong>CHUKA COMRADES</strong></div></div>}
    {usernameOpen && user?.uid && <div className="vibe-community-overlay" role="dialog" aria-modal="true" aria-labelledby="vibe-username-title"><form className="vibe-community-card" onSubmit={saveUsername}>
      <div className="vibe-community-brand"><img src={import.meta.env.BASE_URL + 'chukavibe.jpeg'} alt="" fetchPriority="high" decoding="async"/></div><span className="vibe-kicker">YOUR CHUKA VIBE IDENTITY</span><h1 id="vibe-username-title">Choose your username</h1><p>This is how other students will recognise and mention you in the campus chat. Your username is public; your email and phone number are not shown.</p>
      <label htmlFor="vibe-username">Username</label><div className="vibe-username-input"><span>@</span><input id="vibe-username" value={usernameInput} onChange={e => setUsernameInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder="yourname" minLength={3} maxLength={20} autoComplete="off"/></div><small className="vibe-community-privacy">3–20 characters · letters, numbers and underscores. Must be unique. You can change it later if the new name is available.</small>
      {usernameError && <p className="vibe-error" role="alert">{usernameError}</p>}<button className="vibe-publish" type="submit" disabled={usernameSaving}>{usernameSaving ? 'Saving…' : 'Save username and continue'}</button>
    </form></div>}
    {user?.uid && communitySetupOpen && <div className="vibe-community-overlay" role="dialog" aria-modal="true" aria-labelledby="vibe-community-title"><form className="vibe-community-card" onSubmit={saveCommunityProfile}>
      <div className="vibe-community-brand"><img src={import.meta.env.BASE_URL + 'chukavibe.jpeg'} alt=""/></div><span className="vibe-kicker">CULTURAL COMMUNITIES</span><h1 id="vibe-community-title">Find your community</h1><p>Your community selection helps us organise cultural community spaces. It stays private on your public profile.</p>
      <label htmlFor="vibe-community-select">Your community</label><input id="vibe-community-select" list="vibe-community-options" value={communityName} onChange={e => setCommunityName(e.target.value)} placeholder="Search or choose a community"/><datalist id="vibe-community-options">{KENYAN_COMMUNITIES.map(name => <option key={name} value={name}/>)}</datalist>
      {communityName === 'Other / not listed' && <><label htmlFor="vibe-community-custom">Community name</label><input id="vibe-community-custom" value={customCommunity} onChange={e => setCustomCommunity(e.target.value)} placeholder="Enter your community" maxLength={80}/></>}
      <label htmlFor="vibe-community-subgroup">Sub-community (optional)</label><input id="vibe-community-subgroup" list="vibe-community-subgroups" value={subcommunityName} onChange={e => setSubcommunityName(e.target.value)} placeholder="Choose or enter a sub-community" maxLength={80}/><datalist id="vibe-community-subgroups">{COMMUNITY_SUBGROUPS.map(name => <option key={name} value={name}/>)}</datalist>
      <small className="vibe-community-privacy">Your cultural identity is private and will not appear on public messages.</small>{communityError && <p className="vibe-error" role="alert">{communityError}</p>}<button className="vibe-publish" type="submit" disabled={communitySaving}>{communitySaving ? 'Saving…' : 'Save and continue'}</button><button className="vibe-community-skip" type="button" onClick={() => setCommunitySetupOpen(false)}>Skip for now</button>
    </form></div>}
    <header className="vibe-header"><a className="vibe-wordmark" href="#/chat"><span className="vibe-mark"><MessageCircle size={17}/></span><span>CHUKA <b>VIBE</b></span></a><span className="vibe-campus-tag">YOUR CAMPUS. YOUR PEOPLE.</span><button className="vibe-header-profile" type="button" onClick={() => setTab(tab === "profile" ? "vibe" : "profile")} aria-label="Open my profile"><UserCircle2 size={23}/></button></header>
    <nav className="vibe-mobile-nav" aria-label="Chuka Vibe navigation">{navItems.map(({id,label,Icon}) => <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon size={19}/><span>{label}</span></button>)}</nav>
    <div className="vibe-content">
      <aside className="vibe-rail">{navItems.map(({id,label,Icon}) => <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon size={20}/><span>{label}</span></button>)}<div className="vibe-rail-note"><strong>@{username || 'your_username'}</strong><span>Say it. Share it. Keep Chuka connected.</span></div></aside>
      <main className="vibe-main">
        {tab === 'vibe' && <div className="vibe-chat-heading"><h1>Public</h1></div>}
        {tab === 'inbox' && <section className="vibe-private-area">
          {!user?.uid ? <div className="vibe-inbox-empty"><span className="vibe-empty-icon"><MessageCircle size={28}/></span><h1>Sign in to message</h1><p>Private chats are available to signed-in students only.</p></div> : <>
            <div className="vibe-private-heading"><div><span className="vibe-kicker">PRIVATE AND PERSONAL</span><h1>Chats</h1></div><span className="vibe-private-lock">Only you and the recipient</span></div>
            <form className="vibe-user-search" onSubmit={searchPrivateUsers}><Search size={18}/><input value={usernameSearch} onChange={e => setUsernameSearch(e.target.value)} placeholder="Find a student by @username"/><button type="submit">Search</button></form>
            {usernameResults.length > 0 && <div className="vibe-user-results">{usernameResults.map(identity => <button key={identity.user_id} type="button" onClick={() => openPrivateChat(identity)}><span className="vibe-dm-avatar">{identity.avatar_url ? <img src={identity.avatar_url} alt=""/> : (identity.username || 'C').charAt(0).toUpperCase()}</span><span><strong>@{identity.username}</strong><small>{identity.display_name || 'Chuka student'}</small></span><MessageCircle size={17}/></button>)}</div>}
            {privateError && <p className="vibe-error">{privateError}</p>}
            <div className="vibe-private-layout">
              <div className={activeConversation ? 'vibe-conversation-list compact' : 'vibe-conversation-list'}>
                <h3>Your conversations</h3>
                {privateLoading && !activeConversation && <p className="vibe-dm-empty">Loading chats…</p>}
                {!privateLoading && conversations.length === 0 && <p className="vibe-dm-empty">No private chats yet. Search a student's username above to start one.</p>}
                {conversations.map(conversation => <button key={conversation.id} type="button" className={activeConversation?.id === conversation.id ? 'active' : ''} onClick={() => {setActiveConversation(conversation);setPrivateError('')}}><span className="vibe-dm-avatar">{conversation.peer.avatar_url ? <img src={conversation.peer.avatar_url} alt=""/> : (conversation.peer.username || 'C').charAt(0).toUpperCase()}</span><span><strong>@{conversation.peer.username}</strong><small>{conversation.peer.display_name || 'Chuka student'}</small></span></button>)}
              </div>
              <div className="vibe-private-thread">
                {!activeConversation ? <div className="vibe-dm-empty"><MessageCircle size={28}/><p>Select a chat or search a username to begin.</p></div> : <>
                  <header className="vibe-thread-head"><button type="button" onClick={() => setActiveConversation(null)} className="vibe-back-chat">‹ Chats</button><span className="vibe-dm-avatar">{activeConversation.peer?.avatar_url ? <img src={activeConversation.peer.avatar_url} alt=""/> : (activeConversation.peer?.username || 'C').charAt(0).toUpperCase()}</span><div><strong>@{activeConversation.peer?.username}</strong><small>{activeConversation.peer?.display_name || 'Chuka student'}</small></div></header>
                  <div className="vibe-thread-messages">{privateLoading && privateMessages.length === 0 ? <p className="vibe-dm-empty">Loading messages…</p> : privateMessages.map(message => <div key={message.id} className={message.sender_id === user.uid ? 'vibe-dm-message own' : 'vibe-dm-message'}>{message.body && <p>{message.body}</p>}{message.media_url && message.media_type === 'photo' && <img className="vibe-dm-media" src={message.media_url} alt="Shared photo"/>}{message.media_url && message.media_type === 'video' && <video className="vibe-dm-media" src={message.media_url} controls playsInline preload="metadata"/>}<time>{new Date(message.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time></div>)}</div>
                  <form className="vibe-thread-composer" onSubmit={sendPrivateMessage}><label className="vibe-dm-attach" aria-label="Attach photo or video"><ImagePlus size={19}/><input type="file" accept="image/*,video/*" onChange={e => setPrivateFile(e.target.files?.[0] || null)}/></label><input value={privateDraft} onChange={e => setPrivateDraft(e.target.value)} placeholder={`Message @${activeConversation.peer?.username}…`} maxLength={4000}/>{privateFile && <span className="vibe-file-chip">{privateFile.name}<button type="button" onClick={() => setPrivateFile(null)} aria-label="Remove attachment"><X size={13}/></button></span>}<button type="submit" disabled={privateSending || (!privateDraft.trim() && !privateFile)} aria-label="Send private message">{privateSending ? '…' : <Send size={18}/>}</button></form>
                </>}
              </div>
            </div>
          </>}
        </section>}
        {tab === 'communities' && <section className="vibe-inbox-empty"><span className="vibe-empty-icon"><Users size={28}/></span><span className="vibe-kicker">YOUR CULTURAL SPACES</span><h1>Communities</h1><p>Community group conversations will be separate from the public chat. Your community preference is private and will be used to organise membership.</p><button className="vibe-community-edit" onClick={() => setCommunitySetupOpen(true)}>Edit community preference</button></section>}
        {tab === 'profile' && <div className="vibe-profile-head"><span className="vibe-avatar">{(ownName || 'C').charAt(0).toUpperCase()}</span><div><span className="vibe-kicker">YOUR CHUKA VIBE ID</span><h1>@{username || 'username'}</h1><p>{ownName} · {posts.filter(p => p.author_id === user?.uid).length} messages</p><button type="button" className="vibe-community-edit" onClick={() => {setUsernameInput(username);setUsernameOpen(true)}}>Change username</button><button type="button" className="vibe-community-edit" onClick={() => setCommunitySetupOpen(true)}>Edit community preference</button></div></div>}
        {notice && <p className="vibe-notice" role="status">{notice}</p>}
        {tab === 'vibe' && <section className="vibe-election-hub">
          <div className="vibe-election-top"><span className="vibe-election-icon"><Vote size={21}/></span><div><span className="vibe-kicker">CHUKA VIBE · STUDENT LEADERSHIP</span><h2>CUSA 2027 Elections</h2><p>Election information and candidate updates will live here in Chuka Vibe.</p></div></div>
          <div className="vibe-election-status"><strong>Official 2027 timetable awaiting confirmation</strong><span>We will publish nomination dates, positions, candidate-submitted manifestos, debate notices and verified results when the University or Electoral Commission announces them.</span></div>
          <div className="vibe-election-links"><a href="https://www.chuka.ac.ke/" target="_blank" rel="noreferrer">Official university announcements ↗</a><span>Neutral coverage · Equal candidate access · No endorsements</span></div>
        </section>}
        {tab === 'vibe' && <section className="vibe-polls-area">
          <div className="vibe-polls-heading"><div><span className="vibe-kicker">STUDENT VOICE</span><h2><BarChart3 size={19}/> Campus polls</h2><p>Share priorities and see the community response. These are opinion polls, not official election ballots.</p></div>
            {user?.uid && <button type="button" onClick={() => {setPollDraftOpen(value => !value);setPollError('')}}><Plus size={16}/>{pollDraftOpen ? 'Close' : 'Create poll'}</button>}
          </div>
          {pollDraftOpen && <form className="vibe-poll-create" onSubmit={createVibePoll}>
            <label>Poll question<input value={pollQuestion} onChange={e => setPollQuestion(e.target.value)} maxLength={180} placeholder="What would you like to ask Chuka students?"/></label>
            {pollOptions.map((option,index) => <label key={index}>Option {index+1}<input value={option} onChange={e => setPollOptions(current => current.map((value,i) => i===index ? e.target.value : value))} maxLength={80} placeholder={`Choice ${index+1}`}/></label>)}
            <div className="vibe-poll-create-actions">{pollOptions.length < 6 && <button type="button" onClick={() => setPollOptions(current => [...current, ''])}>Add option</button>}<button type="submit" disabled={pollSaving}>{pollSaving ? 'Publishing…' : 'Publish poll'}</button></div>
          </form>}
          {pollNotice && <p className="vibe-poll-success" role="status"><CheckCircle2 size={15}/>{pollNotice}</p>}
          {pollError && <p className="vibe-error" role="alert">{pollError}</p>}
          {pollLoading ? <p className="vibe-poll-empty">Loading campus polls…</p> : polls.length === 0 ? <p className="vibe-poll-empty">No polls yet. Start a conversation by creating the first one.</p> : polls.map(poll => {
            const counts = pollResults[poll.id] || {}
            const total = Object.values(counts).reduce((sum,value) => sum + Number(value || 0), 0)
            const voted = myPollVotes[poll.id] !== undefined
            return <article className="vibe-poll-card" key={poll.id}>
              <div className="vibe-poll-card-meta"><span>{poll.context_label || 'Campus poll'}</span><small>{total} {total === 1 ? 'response' : 'responses'}</small></div>
              <h3>{poll.question}</h3>
              <div className="vibe-poll-options">{(poll.options || []).map((option,index) => {
                const count = Number(counts[index] || 0)
                const percent = total ? Math.round(count/total*100) : 0
                return <button key={index} type="button" className={myPollVotes[poll.id] === index ? 'selected' : ''} onClick={() => castPollVote(poll,index)} disabled={!user?.uid}>
                  <span className="vibe-poll-option-line"><span>{option}</span>{voted && <strong>{percent}%</strong>}</span>
                  {voted && <span className="vibe-poll-bar"><i style={{width: percent + '%'}}/></span>}
                </button>
              })}</div>
              <div className="vibe-poll-card-footer">{!user?.uid ? 'Sign in to vote' : voted ? 'Your response is included · You can change your vote' : 'Choose one option to vote'}{poll.creator_name && <span>By {poll.creator_name}</span>}</div>
            </article>
          })}
        </section>}
        {tab === 'vibe' && <form className="vibe-chat-composer" onSubmit={publishPost}><button type="button" className="vibe-attach-button" onClick={() => document.getElementById('vibe-chat-file')?.click()} aria-label="Attach photo or video"><ImagePlus size={20}/></button><input ref={composerRef} value={caption} onChange={e => setCaption(e.target.value)} placeholder={replyTo ? `Replying to @${replyTo.author_name}…` : "What's on your mind?"} aria-label="What's on your mind?"/><input id="vibe-chat-file" className="vibe-hidden-file" type="file" accept="image/*,video/*" onChange={e => setFile(e.target.files?.[0] || null)}/>{file && <span className="vibe-file-chip">{file.name}<button type="button" onClick={() => setFile(null)} aria-label="Remove attachment"><X size={13}/></button></span>}<button className="vibe-send-button" type="submit" disabled={posting || (!caption.trim() && !file)} aria-label="Send message">{posting ? '…' : <Send size={18}/>}</button></form>}
        {(tab === 'vibe' || tab === 'profile') && <div className="vibe-chat-list">
          {loading ? <div className="vibe-feed-state">Loading posts…</div> : error ? <div className="vibe-feed-state vibe-error">{error}<button type="button" onClick={loadPosts}>Try again</button></div> : visiblePosts.length === 0 ? <div className="vibe-feed-state"><span className="vibe-empty-icon"><MessageCircle size={28}/></span><h2>No posts yet</h2><p>Be the first to share something with the Chuka community.</p></div> : (replyStyle === 'facebook' ? visiblePosts.filter(post => !post.reply_to_id || !visiblePosts.some(parent => parent.id === post.reply_to_id)) : visiblePosts).map(post => {
            const childReplies = replyStyle === 'facebook' ? visiblePosts.filter(item => item.reply_to_id === post.id) : []
            const parentPost = post.reply_to_id ? posts.find(item => item.id === post.reply_to_id) : null
            return <article className={`vibe-chat-message-wrap ${post.author_id === user?.uid ? 'own' : ''}`} key={post.id}>
              <div className={post.author_id === user?.uid ? 'vibe-chat-message own' : 'vibe-chat-message'}>
                <div className="vibe-chat-avatar">{post.author_avatar_url ? <img src={post.author_avatar_url} alt=""/> : (post.author_name || 'C').charAt(0).toUpperCase()}</div>
                <div className="vibe-chat-bubble"><div className="vibe-chat-meta"><strong>@{post.author_name || 'chuka_student'}</strong>{post.author_id === user?.uid && <span>you</span>}<time>{new Date(post.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time></div>
                  {replyStyle === 'whatsapp' && parentPost && <div className="vibe-reply-quote">Replying to @{parentPost.author_name}: {parentPost.caption || 'Shared media'}</div>}{post.caption && <p>{post.caption}</p>}
                  {post.media_url && post.post_type === 'video' && <video className="vibe-chat-media" src={post.media_url} controls playsInline preload="metadata"/>}
                  {post.media_url && post.post_type === 'photo' && <img className="vibe-chat-media" src={post.media_url} alt="Shared in Chuka Vibe"/>}
                  <div className="vibe-chat-actions"><button type="button" className={liked.has(post.id) ? 'liked' : ''} onClick={() => toggleLike(post.id)}><Heart size={15} fill={liked.has(post.id) ? 'currentColor' : 'none'}/><span>Like · {likeCounts[post.id] || 0}</span></button><button type="button" className={expandedComments.has(post.id) ? 'comment-active' : ''} aria-expanded={expandedComments.has(post.id)} onClick={() => { setExpandedComments(current => { const next = new Set(current); next.has(post.id) ? next.delete(post.id) : next.add(post.id); return next }); if (!expandedComments.has(post.id)) startReply(post) }}><MessageCircle size={16}/><span>Comment · {childReplies.length}</span></button></div>
                </div>
              </div>
              {expandedComments.has(post.id) && <div className="vibe-facebook-comments"><div className="vibe-facebook-replies">{childReplies.map(reply => <div className="vibe-facebook-reply" key={reply.id}><strong>@{reply.author_name || 'chuka_student'}</strong><span>{reply.caption || 'Shared media'}</span><time>{new Date(reply.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time></div>)}</div></div>}
            </article>
          })}
          <div ref={bottomRef}/>
        </div>}

        {tab === 'vibe' && error && <p className="vibe-error">{error}</p>}
      </main>
      <aside className="vibe-right-rail"><div className="vibe-campus-card"><span className="vibe-kicker">CHUKA VIBE</span><h3>Campus life, together.</h3><p>Discover student moments, share updates and connect with the Chuka community.</p></div><div className="vibe-guidelines"><strong>Keep the chat respectful</strong><p>Don't share private information, harass others or post content without permission.</p></div></aside>
    </div>
  </section>
}

export default ChukaVibePage
