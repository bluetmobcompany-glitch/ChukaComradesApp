import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Download, ImagePlus, Sparkles } from 'lucide-react'
import './Welcome2027Page.css'

export default function Welcome2027Page() {
  const canvasRef = useRef(null)
  const [photo, setPhoto] = useState(null)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('New year. New goals. New possibilities.')
  const [photoError, setPhotoError] = useState('')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const w = canvas.width = 1080
    const h = canvas.height = 1350
    const bg = ctx.createLinearGradient(0, 0, w, h)
    bg.addColorStop(0, '#071b27')
    bg.addColorStop(.52, '#123e45')
    bg.addColorStop(1, '#10162c')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    // Soft celebratory light and subtle decorative rings.
    const glow = ctx.createRadialGradient(850, 250, 10, 850, 250, 650)
    glow.addColorStop(0, 'rgba(245,190,91,.45)')
    glow.addColorStop(1, 'rgba(245,190,91,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(255,255,255,.12)'
    ctx.lineWidth = 2
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.arc(930, 250, 120 + i * 72, 0, Math.PI * 2)
      ctx.stroke()
    }

    if (photo) {
      const img = new Image()
      img.onload = () => {
        ctx.save()
        const x = 80, y = 110, pw = 920, ph = 660, r = 38
        ctx.beginPath()
        ctx.moveTo(x + r, y); ctx.arcTo(x + pw, y, x + pw, y + ph, r)
        ctx.arcTo(x + pw, y + ph, x, y + ph, r); ctx.arcTo(x, y + ph, x, y, r)
        ctx.arcTo(x, y, x + pw, y, r); ctx.closePath(); ctx.clip()
        const scale = Math.max(pw / img.width, ph / img.height)
        const sw = img.width * scale, sh = img.height * scale
        ctx.drawImage(img, x + (pw - sw) / 2, y + (ph - sh) / 2, sw, sh)
        const shade = ctx.createLinearGradient(0, y + 350, 0, y + ph)
        shade.addColorStop(0, 'rgba(3,12,22,0)')
        shade.addColorStop(1, 'rgba(3,12,22,.55)')
        ctx.fillStyle = shade
        ctx.fillRect(x, y, pw, ph)
        ctx.restore()
        drawText(ctx, w, h, name, message)
      }
      img.src = photo
    } else {
      // Elegant photo-free artwork so the card is ready before an image is chosen.
      ctx.fillStyle = 'rgba(255,255,255,.07)'
      ctx.beginPath(); ctx.roundRect(80, 110, 920, 660, 38); ctx.fill()
      ctx.textAlign = 'center'
      ctx.fillStyle = '#f4d28c'
      ctx.font = '700 34px Arial'
      ctx.fillText('YOUR 2027 STORY STARTS HERE', 540, 420)
      ctx.font = '180px Georgia'
      ctx.fillStyle = 'rgba(255,255,255,.13)'
      ctx.fillText('2027', 540, 630)
      drawText(ctx, w, h, name, message)
    }

    function drawText(context, width, height, studentName, caption) {
      context.textAlign = 'left'
      context.fillStyle = '#f3d28f'
      context.font = '700 27px Arial'
      context.fillText('CHUKA COMRADES PRESENTS', 86, 855)
      context.fillStyle = '#ffffff'
      context.font = '900 188px Arial'
      context.fillText('HELLO', 78, 1050)
      context.fillStyle = '#f3d28f'
      context.font = '900 188px Arial'
      context.fillText('2027', 78, 1215)
      context.fillStyle = 'rgba(255,255,255,.92)'
      context.font = '500 32px Arial'
      context.fillText(studentName ? 'A fresh chapter for ' + studentName.slice(0, 25) : 'A fresh chapter. A brighter future.', 88, 1280)
      context.font = '500 25px Arial'
      context.fillStyle = 'rgba(255,255,255,.75)'
      context.fillText((caption || '').slice(0, 54), 88, 1322)
    }
  }, [photo, name, message])

  function choosePhoto(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setPhotoError('Please choose an image file.'); return }
    if (file.size > 10 * 1024 * 1024) { setPhotoError('Choose an image smaller than 10 MB.'); return }
    const reader = new FileReader()
    reader.onload = () => { setPhoto(reader.result); setPhotoError('') }
    reader.onerror = () => setPhotoError('We could not read that image. Please try another.')
    reader.readAsDataURL(file)
  }

  function downloadCard() {
    const canvas = canvasRef.current
    if (!canvas) return
    const link = document.createElement('a')
    link.download = 'chuka-comrades-hello-2027.png'
    link.href = canvas.toDataURL('image/png')
    link.click()
  }

  return <main className="welcome27-page">
    <a className="welcome27-back" href="#/my-class"><ArrowLeft size={17}/> Back to Chuka Comrades</a>
    <section className="welcome27-heading"><span><Sparkles size={16}/> OPEN TO EVERYONE · NO ACCOUNT REQUIRED</span><h1>Welcome me to <em>2027</em></h1><p>Make a beautiful New Year card with your own photo. Download it and share it with friends.</p></section>
    <section className="welcome27-workspace">
      <div className="welcome27-editor">
        <label className="welcome27-upload"><ImagePlus size={20}/><span><strong>Upload your photo</strong><small>JPG, PNG or WebP · maximum 10 MB</small></span><input type="file" accept="image/*" onChange={choosePhoto}/></label>
        {photoError && <p className="welcome27-error" role="alert">{photoError}</p>}
        <label>Your name <input value={name} maxLength={30} onChange={event=>setName(event.target.value)} placeholder="Enter your name (optional)"/></label>
        <label>Your New Year message <textarea value={message} maxLength={54} onChange={event=>setMessage(event.target.value)} rows={2}/></label>
        <button type="button" className="welcome27-download" onClick={downloadCard}><Download size={18}/> Download my 2027 design</button>
        <p className="welcome27-privacy">Your photo stays in your browser. It is not uploaded to Chuka Comrades or stored on our servers.</p>
      </div>
      <div className="welcome27-preview"><div className="welcome27-preview-label">YOUR LIVE DESIGN</div><canvas ref={canvasRef} width="1080" height="1350" aria-label="Your personalised Chuka Comrades 2027 greeting card"/></div>
    </section>
    <footer className="welcome27-footer">CHUKA COMRADES · BUILT FOR CHUKA STUDENTS</footer>
  </main>
}
