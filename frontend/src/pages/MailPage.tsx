import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, Inbox, Send, FileText, Archive, AlertOctagon, Trash2, Folder, Pencil, RefreshCw, UserPlus,
  Search, Reply, ReplyAll, Forward, Paperclip, Download, X, Mail, MailOpen, Star, CheckCircle2, AlertTriangle, Loader2,
  ChevronLeft, ChevronRight, Menu, FolderInput, MoreVertical, UserSearch, Square, CheckSquare, MinusSquare,
} from 'lucide-react'
import { MailAccountDialog, MailAccountMenu } from '../components/MailAccounts'
import { MailCompose, type MailDraft } from '../components/MailCompose'
import { useAuth } from '../lib/auth'
import {
  mailApi, defaultBcc, formatAddress, formatMailDate, formatSize, setOpenMailAccount,
  type MailAccount, type MailAddress, type MailFilter, type MailFolder, type MailMessage, type MailSummary, type OutboxMail,
} from '../lib/mail'
import { DISPATCH_FROM, MAIL_COMPOSE, MAIL_HOME, MAIL_OPEN, MAIL_SEARCH } from '../lib/mailTab'
import { draftHtml, forwardHtml, newMailHtml, replyHtml } from '../lib/mailCompose'
import { dateTimeOf } from '../lib/time'

const FOLDER_ICONS: Record<MailFolder['role'], typeof Inbox> = {
  inbox: Inbox, sent: Send, drafts: FileText, archive: Archive, junk: AlertOctagon, trash: Trash2, other: Folder,
}
const FOLDER_LABELS: Partial<Record<MailFolder['role'], string>> = {
  inbox: 'Inbox', sent: 'Sent', drafts: 'Drafts', archive: 'Archive', junk: 'Spam', trash: 'Trash',
}
const MAIN_ROLES: MailFolder['role'][] = ['inbox', 'sent', 'drafts', 'archive', 'junk', 'trash']
const AUTO_CHECK_MS = 2 * 60 * 1000
const AVATAR_COLORS = ['#1a73e8', '#d93025', '#188038', '#e37400', '#9334e6', '#c5221f', '#007b83', '#5f6368', '#b31412', '#1967d2']

function folderLabel(f: MailFolder) {
  return (f.depth === 0 || f.role !== 'other') && FOLDER_LABELS[f.role] ? FOLDER_LABELS[f.role]! : f.name
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}

function avatarColor(seed: string) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}

function Avatar({ who, size = 40 }: { who: MailAddress | null | undefined; size?: number }) {
  const label = who?.name || who?.email || '?'
  return (
    <span className="gm-avatar" style={{ width: size, height: size, background: avatarColor((who?.email || label).toLowerCase()), fontSize: size * 0.42 }} aria-hidden>
      {label.replace(/^["'\s]+/, '').charAt(0).toUpperCase()}
    </span>
  )
}

/** "Re: Fwd: Offer" → "offer": mails with the same subject are one conversation, as in Gmail */
function threadKey(subject: string) {
  const k = subject.replace(/^\s*((re|fwd?|aw|wg)\s*(\[\d+\])?\s*:\s*)+/i, '').trim().toLowerCase()
  return k && k !== '(no subject)' ? k : ''
}

interface Thread {
  key: string
  /** Newest first */
  items: MailSummary[]
  latest: MailSummary
  uids: number[]
  unread: boolean
  starred: boolean
  attach: boolean
}

function groupThreads(list: MailSummary[]): Thread[] {
  const map = new Map<string, MailSummary[]>()
  for (const m of list) {
    const key = threadKey(m.subject) || `#${m.uid}`
    const items = map.get(key)
    if (items) items.push(m)
    else map.set(key, [m])
  }
  return [...map.entries()].map(([key, items]) => ({
    key, items, latest: items[0], uids: items.map((i) => i.uid),
    unread: items.some((i) => !i.seen), starred: items.some((i) => i.flagged), attach: items.some((i) => i.has_attachment),
  }))
}

interface MailboxProps {
  account: MailAccount
  /** Back to NCRC, and the account menu, at the right of the top bar */
  backButton: React.ReactNode
  accountMenu: React.ReactNode
  /** A dialog of the account menu is open: no keyboard shortcuts */
  blocked: boolean
  /** Grows when a mail has gone out, so the open folder is loaded again */
  sentCount: number
  onQueued: (mail: OutboxMail, written: MailDraft) => void
  /** A mail made ready elsewhere (quotation), to be checked and sent */
  prepared: MailDraft | null
  onPreparedOpened: () => void
  /** A mail taken back by Undo send; opens when no other mail is being written */
  undone: MailDraft | null
  onUndoneOpened: () => void
}

/** One account, laid out like Gmail: folders on the left, the list, and a mail opened in place of the list */
function Mailbox({ account, backButton, accountMenu, blocked, sentCount, onQueued, prepared, onPreparedOpened, undone, onUndoneOpened }: MailboxProps) {
  const [folders, setFolders] = useState<MailFolder[]>([])
  const [folder, setFolder] = useState('INBOX')
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<MailFilter>('')
  const [onlyAttachments, setOnlyAttachments] = useState(false)
  const [list, setList] = useState<MailSummary[]>([])
  const [total, setTotal] = useState(0)
  const [perPage, setPerPage] = useState(25)
  const [listLoading, setListLoading] = useState(false)
  const [listError, setListError] = useState('')
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [cursor, setCursor] = useState(-1)
  /** The conversation that is open: its key and its mails, oldest first */
  const [open, setOpen] = useState<{ key: string; items: MailSummary[] } | null>(null)
  const [bodies, setBodies] = useState<Record<number, MailMessage>>({})
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [draft, setDraft] = useState<MailDraft | null>(null)
  const [checking, setChecking] = useState(false)
  const [working, setWorking] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [navMini, setNavMini] = useState(false)
  const [moveFor, setMoveFor] = useState<number[] | null>(null)
  /** The mail whose ⋮ menu is open */
  const [menuFor, setMenuFor] = useState<number | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!prepared) return
    setDraft((current) => current ?? { ...prepared, bcc: defaultBcc(account, prepared.to) })
    onPreparedOpened()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prepared])

  useEffect(() => {
    if (!undone || draft) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(undone)
    onUndoneOpened()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undone, draft])

  /** One mail is written at a time: another one must not slip into the open window */
  const write = (mail: MailDraft) => {
    if (draft) { window.alert('You are still writing a mail. Send or close it first (closing saves it in Drafts).'); return }
    setDraft(mail)
  }

  const loadFolders = useCallback(() => mailApi.folders().then(({ data }) => setFolders(data)).catch(() => undefined), [])

  const loadList = useCallback((quiet = false) => {
    if (!quiet) setListLoading(true)
    setListError('')
    return mailApi.messages(folder, page, search, filter)
      .then((res) => { setList(res.data); setTotal(res.total); setPerPage(res.per_page) })
      .catch((e: Error) => { if (!quiet) { setList([]); setTotal(0) } setListError(e.message) })
      .finally(() => setListLoading(false))
  }, [folder, page, search, filter])

  useEffect(() => { void loadFolders() }, [loadFolders])
  useEffect(() => { void loadList() }, [loadList])

  const getMessages = useCallback(async () => {
    setChecking(true)
    await Promise.all([loadFolders(), loadList(true)])
    setChecking(false)
  }, [loadFolders, loadList])

  // Look for new mail every couple of minutes while the page is visible
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void getMessages()
    }, AUTO_CHECK_MS)
    return () => window.clearInterval(timer)
  }, [getMessages])

  // A mail went out: Sent and the counts have changed
  const refresh = useRef(getMessages)
  useEffect(() => { refresh.current = getMessages }, [getMessages])
  useEffect(() => { if (sentCount > 0) void refresh.current() }, [sentCount])

  const visibleList = useMemo(() => onlyAttachments ? list.filter((m) => m.has_attachment) : list, [list, onlyAttachments])
  const threads = useMemo(() => groupThreads(visibleList), [visibleList])
  const currentFolder = folders.find((f) => f.path === folder)
  const role = currentFolder?.role ?? (folder === 'INBOX' ? 'inbox' : 'other')
  const isDrafts = role === 'drafts'
  const isSentLike = role === 'sent' || role === 'drafts'
  const ownEmail = account.email.toLowerCase()
  const isMe = (a: MailAddress | null | undefined) => a?.email?.toLowerCase() === ownEmail
  const shortName = (a: MailAddress | null | undefined) => isMe(a) ? 'me' : (a?.name || a?.email?.split('@')[0] || '(unknown)')

  const tickedThreads = threads.filter((t) => ticked.has(t.key))
  const tickedUids = tickedThreads.flatMap((t) => t.uids)
  const allTicked = threads.length > 0 && tickedThreads.length === threads.length

  const adjustUnread = (path: string, delta: number) => {
    setFolders((all) => all.map((f) => f.path === path && f.unread !== null ? { ...f, unread: Math.max(0, f.unread + delta) } : f))
  }

  // ---------------------------------------------------------------- reading

  const setSeen = async (uids: number[], value: boolean) => {
    const change = list.filter((m) => uids.includes(m.uid) && m.seen !== value).map((m) => m.uid)
    if (!change.length) return
    setList((items) => items.map((m) => change.includes(m.uid) ? { ...m, seen: value } : m))
    adjustUnread(folder, value ? -change.length : change.length)
    try {
      for (const uid of change) await mailApi.setFlags(folder, uid, { seen: value })
    } catch (e) {
      window.alert((e as Error).message)
      void getMessages()
    }
  }

  const loadBody = (uid: number) => {
    const wasUnread = list.find((m) => m.uid === uid)?.seen === false
    if (bodies[uid]) {
      // Read before and marked unread since: opening it makes it read again
      if (wasUnread) void setSeen([uid], true)
      return
    }
    mailApi.message(folder, uid)
      .then(({ data }) => {
        setBodies((b) => ({ ...b, [uid]: data }))
        if (wasUnread) {
          setList((items) => items.map((m) => m.uid === uid ? { ...m, seen: true } : m))
          adjustUnread(folder, -1)
        }
      })
      .catch((e: Error) => window.alert(e.message))
  }

  const editDraft = (message: MailMessage) => write({
    title: 'Draft',
    to: message.to.map(formatAddress).join(', '),
    cc: message.cc.map(formatAddress).join(', '),
    bcc: message.bcc.map(formatAddress).join(', '),
    subject: message.subject === '(no subject)' ? '' : message.subject,
    html: draftHtml(message),
    kept: message.attachments.map((a) => ({ ...a, folder, uid: message.uid })),
    draftUid: message.uid,
    draftFolder: folder,
  })

  const openThread = (t: Thread) => {
    // A draft opens in the writing window, as in Gmail
    if (isDrafts) {
      mailApi.message(folder, t.latest.uid).then(({ data }) => editDraft(data)).catch((e: Error) => window.alert(e.message))
      return
    }
    const items = [...t.items].reverse()
    const show = new Set(items.filter((m) => !m.seen).map((m) => m.uid))
    show.add(t.latest.uid)
    setOpen({ key: t.key, items })
    setExpanded(show)
    show.forEach(loadBody)
    setCursor(threads.findIndex((x) => x.key === t.key))
  }
  const closeThread = () => setOpen(null)

  // Opened from a record's mails (/mail?open=<Message-ID>): that mail's conversation in Sent, ready to reply;
  // /mail?search=…: the Inbox searched for the replies
  const wantUid = useRef<number | null>(null)
  useEffect(() => {
    if (!MAIL_OPEN && !MAIL_SEARCH) return
    window.history.replaceState(null, '', MAIL_HOME)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (MAIL_SEARCH) { setSearchInput(MAIL_SEARCH); setSearch(MAIL_SEARCH); return }
    mailApi.locate(MAIL_OPEN as string)
      .then(async ({ folder: where, uid }) => {
        const { data } = await mailApi.message(where, uid)
        const subject = data.subject.replace(/^\s*((re|fwd?)\s*:\s*)+/i, '').trim()
        wantUid.current = uid
        setFolder(where)
        setPage(1)
        if (subject && subject !== '(no subject)') { setSearchInput(subject); setSearch(subject) }
      })
      .catch((e: Error) => window.alert(e.message))
  }, [])
  useEffect(() => {
    const uid = wantUid.current
    if (uid === null) return
    const t = threads.find((x) => x.uids.includes(uid))
    if (t) { wantUid.current = null; openThread(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threads])

  const toggleExpanded = (uid: number) => {
    if (!expanded.has(uid)) loadBody(uid)
    setExpanded((s) => {
      const next = new Set(s)
      if (next.has(uid)) next.delete(uid)
      else next.add(uid)
      return next
    })
  }

  // ---------------------------------------------------------------- actions

  const changeFolder = (path: string, nextFilter: MailFilter = '') => {
    setFolder(path)
    setFilter(nextFilter)
    setPage(1)
    setOpen(null)
    setTicked(new Set())
    setCursor(-1)
    setNavOpen(false)
  }

  const runSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(1)
    setOpen(null)
    setSearch(searchInput.trim())
  }

  /** Mails moved away or deleted: out of the list, and the open conversation closes */
  const dropUids = (uids: number[]) => {
    const gone = new Set(uids)
    const unreadGone = list.filter((m) => gone.has(m.uid) && !m.seen).length
    if (unreadGone) adjustUnread(folder, -unreadGone)
    setList((items) => items.filter((m) => !gone.has(m.uid)))
    setTotal((t) => Math.max(0, t - uids.length))
    setTicked(new Set())
    if (open && open.items.some((m) => gone.has(m.uid))) setOpen(null)
  }

  /** One after the other: every request opens its own connection to the mail server */
  const each = async (uids: number[], run: (uid: number) => Promise<unknown>) => {
    if (!uids.length) return
    setWorking(true)
    const done: number[] = []
    try {
      for (const uid of uids) { await run(uid); done.push(uid) }
    } catch (e) {
      window.alert((e as Error).message)
    } finally {
      dropUids(done)
      setWorking(false)
      void loadFolders()
      void loadList(true)
    }
  }
  const remove = (uids: number[]) => each(uids, (uid) => mailApi.remove(folder, uid))
  const moveTo = (uids: number[], to: string) => each(uids, (uid) => mailApi.move(folder, uid, to))

  const setStar = async (uids: number[], value: boolean) => {
    setList((items) => items.map((m) => uids.includes(m.uid) ? { ...m, flagged: value } : m))
    try {
      for (const uid of uids) await mailApi.setFlags(folder, uid, { flagged: value })
    } catch (e) {
      window.alert((e as Error).message)
      void getMessages()
    }
  }
  /** Gmail: a star on a conversation goes on its newest mail; taking it off clears them all */
  const toggleThreadStar = (t: Thread) => t.starred
    ? void setStar(t.items.filter((m) => m.flagged).map((m) => m.uid), false)
    : void setStar([t.latest.uid], true)

  const toggleTick = (key: string) => setTicked((s) => {
    const next = new Set(s)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  // ---------------------------------------------------------------- writing

  const newMail = () => write({ title: 'New Message', to: '', cc: '', bcc: defaultBcc(account), subject: '', html: newMailHtml(), kept: [] })
  /** Who a reply goes to, as in Gmail: the sender (and, for all, the others in To), Cc stays Cc; never yourself */
  const replyPeople = (message: MailMessage, all: boolean): { to: MailAddress[]; cc: MailAddress[] } => {
    const taken = new Set([ownEmail])
    const fresh = (people: MailAddress[]) => people.filter((a) => {
      const email = a.email.toLowerCase()
      if (!email || taken.has(email)) return false
      taken.add(email)
      return true
    })
    // A mail you sent yourself is answered to the people it went to
    const sender = message.reply_to[0] ?? message.from
    const to = fresh([...(isMe(message.from) || !sender ? message.to : [sender]), ...(all ? message.to : [])])
    const cc = all ? fresh(message.cc) : []
    return to.length ? { to, cc } : cc.length ? { to: cc, cc: [] } : { to: sender ? [sender] : [], cc: [] }
  }
  /** Reply all is only offered when it reaches more people than Reply */
  const hasReplyAll = (message: MailMessage) => {
    const all = replyPeople(message, true)
    return all.to.length + all.cc.length > replyPeople(message, false).to.length
  }
  const reply = (message: MailMessage, all: boolean) => {
    const people = replyPeople(message, all)
    const to = people.to.map(formatAddress).join(', ')
    const cc = people.cc.map(formatAddress).join(', ')
    write({
      title: all ? 'Reply All' : 'Reply',
      to,
      cc,
      bcc: defaultBcc(account, to, cc),
      subject: /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`,
      html: replyHtml(message),
      kept: [],
      replyUid: message.uid,
      replyFolder: folder,
    })
  }
  const forward = (message: MailMessage) => write({
    title: 'Forward', to: '', cc: '', bcc: defaultBcc(account),
    subject: /^fwd?:/i.test(message.subject) ? message.subject : `Fwd: ${message.subject}`,
    html: forwardHtml(message),
    kept: message.attachments.map((a) => ({ ...a, folder, uid: message.uid })),
  })
  /** A draft gets a new number every time it is saved, and is gone once sent */
  const draftsChanged = () => { void getMessages() }

  /** Gmail: this mail and the later ones of the conversation become unread, and the list comes back */
  const unreadFrom = (uid: number) => {
    if (!open) return
    void setSeen(open.items.slice(open.items.findIndex((m) => m.uid === uid)).map((m) => m.uid), false)
    closeThread()
  }
  const mailsFrom = (email: string) => {
    setSearchInput(`from:${email}`)
    setSearch(`from:${email}`)
    setFilter('')
    setOnlyAttachments(false)
    setPage(1)
    setTicked(new Set())
    setOpen(null)
  }

  const openUids = open?.items.map((m) => m.uid) ?? []
  const lastOpen = open ? [...open.items].reverse().map((m) => bodies[m.uid]).find(Boolean) ?? null : null
  const openIndex = open ? threads.findIndex((t) => t.key === open.key) : -1

  // ---------------------------------------------------------------- Gmail keyboard shortcuts

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keyHandler.current = (e: KeyboardEvent) => {
    if (menuFor !== null) { if (e.key === 'Escape') { e.preventDefault(); setMenuFor(null) } return }
    if (blocked || draft || moveFor || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
    const key = e.key
    const handled = () => e.preventDefault()
    const target = open ? openUids : (threads[cursor]?.uids ?? [])
    const step = (by: number) => {
      if (open) { const t = threads[openIndex + by]; if (t) openThread(t) }
      else setCursor((c) => Math.max(0, Math.min(threads.length - 1, c + by)))
    }

    if (key === 'c') { handled(); newMail() }
    else if (key === '/') { handled(); searchRef.current?.focus() }
    else if (key === 'j' || (!open && key === 'ArrowDown')) { handled(); step(1) }
    else if (key === 'k' || (!open && key === 'ArrowUp')) { handled(); step(-1) }
    else if ((key === 'o' || key === 'Enter') && !open && threads[cursor]) { handled(); openThread(threads[cursor]) }
    else if ((key === 'u' || key === 'Escape') && open) { handled(); closeThread() }
    else if (key === 'x' && !open && threads[cursor]) { handled(); toggleTick(threads[cursor].key) }
    else if (key === 'F5') { handled(); void getMessages() }
    else if (!target.length) return
    else if (key === 'e' && role !== 'archive') { handled(); void moveTo(target, 'archive') }
    else if (key === '#' || key === 'Delete') { handled(); void remove(target) }
    else if (key === '!' && role !== 'junk') { handled(); void moveTo(target, 'junk') }
    else if (key === 'I') { handled(); void setSeen(target, true) }
    else if (key === 'U') { handled(); void setSeen(target, false); if (open) closeThread() }
    else if (key === 's') { handled(); const t = open ? threads[openIndex] : threads[cursor]; if (t) toggleThreadStar(t) }
    else if (open && lastOpen && key === 'r') { handled(); reply(lastOpen, false) }
    else if (open && lastOpen && key === 'a') { handled(); reply(lastOpen, true) }
    else if (open && lastOpen && key === 'f') { handled(); forward(lastOpen) }
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (cursor >= 0 && !open) document.querySelector(`[data-thread-index="${cursor}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [cursor, open])

  // ---------------------------------------------------------------- render

  const totalPages = Math.max(1, Math.ceil(total / perPage))
  const firstShown = total === 0 ? 0 : (page - 1) * perPage + 1
  const lastShown = Math.min(page * perPage, total)
  const byRole = (r: MailFolder['role']) => folders.find((f) => f.role === r && f.depth === 0) ?? folders.find((f) => f.role === r)
  const mainFolders = MAIN_ROLES.map(byRole).filter((f): f is MailFolder => Boolean(f))
  const otherFolders = folders.filter((f) => !mainFolders.includes(f))
  const inboxPath = byRole('inbox')?.path ?? 'INBOX'
  const starredView = filter === 'starred'
  const placeLabel = starredView ? 'Starred' : currentFolder ? folderLabel(currentFolder) : 'Inbox'

  const navItem = (key: string, Icon: typeof Inbox, label: string, active: boolean, onClick: () => void, count?: number | null, strong = false) => (
    <button key={key} type="button" className={`gm-navitem${active ? ' active' : ''}${strong && count ? ' strong' : ''}`} onClick={onClick} title={label}>
      <Icon size={18} /> <span className="gm-navitem__label">{label}</span>
      {count ? <span className="gm-navitem__count">{count}</span> : null}
    </button>
  )

  const moveTargets = folders.filter((f) => f.path !== folder && f.role !== 'drafts')

  const actionButtons = (uids: number[]) => (
    <>
      {role !== 'archive' ? <button type="button" className="gm-iconbtn" title="Archive (e)" aria-label="Archive" onClick={() => void moveTo(uids, 'archive')}><Archive size={18} /></button> : null}
      {role === 'junk'
        ? <button type="button" className="gm-iconbtn" title="Not spam: move to Inbox" aria-label="Not spam" onClick={() => void moveTo(uids, inboxPath)}><Inbox size={18} /></button>
        : <button type="button" className="gm-iconbtn" title="Report spam (!)" aria-label="Report spam" onClick={() => void moveTo(uids, 'junk')}><AlertOctagon size={18} /></button>}
      <button type="button" className="gm-iconbtn" title={role === 'trash' ? 'Delete forever (#)' : 'Delete (#)'} aria-label="Delete" onClick={() => void remove(uids)}><Trash2 size={18} /></button>
      <span className="gm-sep" />
      <button type="button" className="gm-iconbtn" title="Move to" aria-label="Move to" onClick={() => setMoveFor(uids)}><FolderInput size={18} /></button>
    </>
  )

  return (
    <div className={`gm-app${navMini ? ' gm-app--mini' : ''}${navOpen ? ' gm-app--navopen' : ''}`}>
      <header className="gm-top">
        <button type="button" className="gm-iconbtn gm-top__menu" aria-label="Main menu" title="Main menu"
          onClick={() => (window.matchMedia('(max-width: 900px)').matches ? setNavOpen(!navOpen) : setNavMini(!navMini))}><Menu size={20} /></button>
        <div className="gm-brand">
          <img className="gm-logo" src={`${import.meta.env.BASE_URL}namotech-logo.png`} alt="Namotech Consultancy" />
          <span className="gm-appname">Mail</span>
        </div>
        <form className="gm-search" onSubmit={runSearch} role="search">
          <button type="submit" className="gm-iconbtn" aria-label="Search"><Search size={19} /></button>
          <input ref={searchRef} value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search mail" aria-label="Search mail" />
          {searchInput || search ? <button type="button" className="gm-iconbtn" aria-label="Clear search" onClick={() => { setSearchInput(''); setSearch(''); setPage(1) }}><X size={18} /></button> : null}
        </form>
        <div className="gm-top__end">
          {backButton}
          {accountMenu}
        </div>
      </header>

      <div className="gm-body">
        {navOpen ? <div className="gm-scrim" onClick={() => setNavOpen(false)} /> : null}
        <aside className="gm-nav" aria-label="Folders">
          <button type="button" className="gm-composebtn" onClick={() => { setNavOpen(false); newMail() }} title="Compose (c)">
            <Pencil size={20} /> <span>Compose</span>
          </button>
          <nav className="gm-navlist">
            {(mainFolders.length ? mainFolders : [{ path: 'INBOX', name: 'Inbox', depth: 0, role: 'inbox', unread: null, total: null } as MailFolder]).flatMap((f) => {
              const item = navItem(f.path, FOLDER_ICONS[f.role], folderLabel(f), f.path === folder && !starredView, () => changeFolder(f.path),
                f.role === 'drafts' ? f.total : f.role === 'sent' || f.role === 'trash' || f.role === 'archive' ? null : f.unread, f.role === 'inbox')
              return f.role === 'inbox'
                ? [item, navItem('__starred', Star, 'Starred', starredView && folder === inboxPath, () => changeFolder(inboxPath, 'starred'))]
                : [item]
            })}
            {otherFolders.length ? <div className="gm-navhead">Folders</div> : null}
            {otherFolders.map((f) => navItem(f.path, Folder, folderLabel(f), f.path === folder && !starredView, () => changeFolder(f.path), f.unread))}
          </nav>
          <p className="gm-nav__who" title={account.email}>{account.email}</p>
        </aside>

        <main className="gm-main">
          {open ? (
            <section className="gm-read" aria-label="Conversation">
              <div className="gm-bar">
                <button type="button" className="gm-iconbtn" title={`Back to ${placeLabel} (u)`} aria-label="Back" onClick={closeThread}><ArrowLeft size={18} /></button>
                <span className="gm-sep" />
                {actionButtons(openUids)}
                <button type="button" className="gm-iconbtn" title="Mark as unread (U)" aria-label="Mark as unread" onClick={() => { void setSeen(openUids, false); closeThread() }}><Mail size={18} /></button>
                {working ? <Loader2 size={16} className="tb-spin gm-muted" /> : null}
                <span className="tb-spacer" />
                {threads.length && openIndex >= 0 ? (
                  <span className="gm-pager">
                    <span>{openIndex + 1} of {threads.length}</span>
                    <button type="button" className="gm-iconbtn" disabled={openIndex <= 0} aria-label="Newer (k)" title="Newer (k)" onClick={() => openThread(threads[openIndex - 1])}><ChevronLeft size={18} /></button>
                    <button type="button" className="gm-iconbtn" disabled={openIndex >= threads.length - 1} aria-label="Older (j)" title="Older (j)" onClick={() => openThread(threads[openIndex + 1])}><ChevronRight size={18} /></button>
                  </span>
                ) : null}
              </div>

              <div className="gm-read__scroll">
                <h1 className="gm-subject">
                  {open.items[open.items.length - 1]?.subject}
                  <span className="gm-chip">{placeLabel}</span>
                </h1>

                {open.items.map((m) => {
                  const full = bodies[m.uid]
                  const isOpen = expanded.has(m.uid)
                  const starred = list.find((x) => x.uid === m.uid)?.flagged ?? m.flagged
                  const people = full ? [...full.to, ...full.cc] : []
                  return (
                    <article key={m.uid} className={`gm-msg${isOpen ? ' open' : ''}`}>
                      <div className="gm-msg__head" onClick={() => (open.items.length > 1 ? toggleExpanded(m.uid) : undefined)}>
                        <Avatar who={m.from} />
                        <div className="gm-msg__who">
                          <div className="gm-msg__from">
                            <strong>{m.from?.name || m.from?.email || '(unknown)'}</strong>
                            {m.from?.name && isOpen ? <span className="gm-muted"> &lt;{m.from.email}&gt;</span> : null}
                          </div>
                          {isOpen ? (
                            <div className="gm-muted gm-msg__to" title={people.map(formatAddress).join(', ') || undefined}>
                              to {full ? people.map(shortName).join(', ') || '—' : shortName(m.to_first)}
                            </div>
                          ) : <div className="gm-muted gm-msg__snip">{m.snippet || ''}</div>}
                        </div>
                        <span className="gm-msg__date" title={m.date ? dateTimeOf(m.date) : undefined}>{m.date ? (isOpen ? dateTimeOf(m.date) : formatMailDate(m.date)) : ''}</span>
                        {isOpen ? (
                          <span className="gm-msg__tools" onClick={(e) => e.stopPropagation()}>
                            <button type="button" className={`gm-iconbtn gm-star${starred ? ' on' : ''}`} aria-label={starred ? 'Remove star' : 'Star'} title={starred ? 'Remove star' : 'Star'} onClick={() => void setStar([m.uid], !starred)}><Star size={18} fill={starred ? 'currentColor' : 'none'} /></button>
                            <button type="button" className="gm-iconbtn" aria-label="Reply" title="Reply" disabled={!full} onClick={() => full && reply(full, false)}><Reply size={18} /></button>
                            {full && hasReplyAll(full) ? <button type="button" className="gm-iconbtn" aria-label="Reply all" title="Reply all" onClick={() => reply(full, true)}><ReplyAll size={18} /></button> : null}
                            <button type="button" className="gm-iconbtn" aria-label="Forward" title="Forward" disabled={!full} onClick={() => full && forward(full)}><Forward size={18} /></button>
                            <span className="gm-menuwrap">
                              <button type="button" className="gm-iconbtn gm-more" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={menuFor === m.uid} disabled={!full} onClick={() => setMenuFor(menuFor === m.uid ? null : m.uid)}><MoreVertical size={18} /></button>
                              {full && menuFor === m.uid ? (
                                <>
                                  <span className="gm-menuscrim" onClick={() => setMenuFor(null)} />
                                  <span className="gm-menu" role="menu" aria-label="More" onClick={() => setMenuFor(null)}>
                                    <button type="button" role="menuitem" onClick={() => reply(full, false)}><Reply size={16} /> <span>Reply</span></button>
                                    {hasReplyAll(full) ? <button type="button" role="menuitem" onClick={() => reply(full, true)}><ReplyAll size={16} /> <span>Reply all</span></button> : null}
                                    <button type="button" role="menuitem" onClick={() => forward(full)}><Forward size={16} /> <span>Forward</span></button>
                                    <span className="gm-menu__line" />
                                    <button type="button" role="menuitem" onClick={() => unreadFrom(m.uid)}><Mail size={16} /> <span>Mark unread from here</span></button>
                                    {m.from?.email && !isMe(m.from) ? <button type="button" role="menuitem" onClick={() => mailsFrom(m.from!.email)}><UserSearch size={16} /> <span>Mails from {m.from.name || m.from.email}</span></button> : null}
                                  </span>
                                </>
                              ) : null}
                            </span>
                          </span>
                        ) : null}
                      </div>
                      {isOpen ? (
                        <div className="gm-msg__body">
                          {!full ? <p className="gm-muted">Loading…</p> : (
                            <>
                              <MessageBody message={full} />
                              {full.attachments.length ? (
                                <div className="gm-attach">
                                  <div className="gm-attach__head">
                                    <strong>{full.attachments.length} {full.attachments.length === 1 ? 'attachment' : 'attachments'}</strong>
                                    <span className="gm-muted"> · {formatSize(full.attachments.reduce((s, a) => s + a.size, 0))}</span>
                                    {full.attachments.length > 1 ? (
                                      <button type="button" className="gm-link" onClick={() => full.attachments.forEach((a) => void mailApi.downloadAttachment(folder, full.uid, a.part, a.name).catch(() => undefined))}>
                                        <Download size={14} /> Download all
                                      </button>
                                    ) : null}
                                  </div>
                                  <div className="gm-attach__list">
                                    {full.attachments.map((a) => (
                                      <button key={a.part} type="button" className="gm-attcard" title={`Download ${a.name}`}
                                        onClick={() => void mailApi.downloadAttachment(folder, full.uid, a.part, a.name).catch((e: Error) => window.alert(e.message))}>
                                        <span className="gm-attcard__icon"><Paperclip size={18} /></span>
                                        <span className="gm-attcard__name">{a.name}</span>
                                        <small>{formatSize(a.size)}</small>
                                        <Download size={15} className="gm-attcard__dl" />
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ) : null}
                            </>
                          )}
                        </div>
                      ) : null}
                    </article>
                  )
                })}

                <div className="gm-replybar">
                  <button type="button" className="gm-pill" disabled={!lastOpen} onClick={() => lastOpen && reply(lastOpen, false)}><Reply size={16} /> Reply</button>
                  {lastOpen && hasReplyAll(lastOpen) ? <button type="button" className="gm-pill" onClick={() => reply(lastOpen, true)}><ReplyAll size={16} /> Reply all</button> : null}
                  <button type="button" className="gm-pill" disabled={!lastOpen} onClick={() => lastOpen && forward(lastOpen)}><Forward size={16} /> Forward</button>
                </div>
              </div>
            </section>
          ) : (
            <section className="gm-listview" aria-label="Messages">
              <div className="gm-bar">
                <button type="button" className="gm-iconbtn gm-tick" aria-label={allTicked ? 'Untick all' : 'Tick all'} title={allTicked ? 'Untick all' : 'Tick all'}
                  onClick={() => setTicked(allTicked || tickedThreads.length ? new Set() : new Set(threads.map((t) => t.key)))}>
                  {allTicked ? <CheckSquare size={18} /> : tickedThreads.length ? <MinusSquare size={18} /> : <Square size={18} />}
                </button>
                {tickedThreads.length ? (
                  <>
                    {actionButtons(tickedUids)}
                    <button type="button" className="gm-iconbtn" title="Mark as read (I)" aria-label="Mark as read" onClick={() => void setSeen(tickedUids, true)}><MailOpen size={18} /></button>
                    <button type="button" className="gm-iconbtn" title="Mark as unread (U)" aria-label="Mark as unread" onClick={() => void setSeen(tickedUids, false)}><Mail size={18} /></button>
                    <button type="button" className="gm-iconbtn" title="Star" aria-label="Star" onClick={() => void setStar(tickedThreads.map((t) => t.latest.uid), true)}><Star size={18} /></button>
                    <span className="gm-muted gm-bar__count">{tickedThreads.length} selected</span>
                  </>
                ) : (
                  <>
                    <button type="button" className="gm-iconbtn" onClick={() => void getMessages()} title="Refresh" aria-label="Refresh" disabled={checking}>
                      <RefreshCw size={18} className={checking ? 'tb-spin' : undefined} />
                    </button>
                    <span className="gm-chips">
                      {!starredView ? (
                        <button type="button" className={`gm-fchip${filter === 'unread' ? ' on' : ''}`} onClick={() => { setFilter(filter === 'unread' ? '' : 'unread'); setPage(1) }}>Unread</button>
                      ) : null}
                      <button type="button" className={`gm-fchip${onlyAttachments ? ' on' : ''}`} onClick={() => setOnlyAttachments(!onlyAttachments)}><Paperclip size={13} /> Has attachment</button>
                    </span>
                  </>
                )}
                {working ? <Loader2 size={16} className="tb-spin gm-muted" /> : null}
                <span className="tb-spacer" />
                <span className="gm-pager">
                  <span>{total ? `${firstShown}–${lastShown} of ${total}` : ''}</span>
                  <button type="button" className="gm-iconbtn" disabled={page <= 1} onClick={() => { setPage(page - 1); setTicked(new Set()) }} aria-label="Newer" title="Newer"><ChevronLeft size={18} /></button>
                  <button type="button" className="gm-iconbtn" disabled={page >= totalPages} onClick={() => { setPage(page + 1); setTicked(new Set()) }} aria-label="Older" title="Older"><ChevronRight size={18} /></button>
                </span>
              </div>

              {search ? <div className="gm-searchnote">Results for “{search}” in {placeLabel}</div> : null}

              <div className="gm-rows" role="list">
                {listLoading ? <p className="gm-note"><Loader2 size={18} className="tb-spin" /> Loading…</p>
                  : listError ? <p className="gm-note tb-error">{listError}</p>
                    : threads.length === 0 ? <p className="gm-note">{filter || onlyAttachments || search ? 'No mails match.' : `No mail in ${placeLabel}.`}</p>
                      : threads.map((t, i) => {
                        const m = t.latest
                        const people = isSentLike
                          ? `To: ${shortName(m.to_first)}`
                          : [...new Set([...t.items].reverse().map((x) => shortName(x.from)))].join(', ')
                        const on = ticked.has(t.key)
                        return (
                          <div key={t.key} role="listitem" data-thread-index={i}
                            className={`gm-row${t.unread ? ' unread' : ''}${on ? ' ticked' : ''}${i === cursor ? ' cursor' : ''}`}
                            onClick={() => openThread(t)}>
                            <span className="gm-row__lead" onClick={(e) => e.stopPropagation()}>
                              <button type="button" className="gm-iconbtn gm-tick" aria-label={on ? 'Untick' : 'Tick'} onClick={() => toggleTick(t.key)}>
                                {on ? <CheckSquare size={18} /> : <Square size={18} />}
                              </button>
                              <button type="button" className={`gm-iconbtn gm-star${t.starred ? ' on' : ''}`} aria-label={t.starred ? 'Remove star' : 'Star'} title={t.starred ? 'Starred' : 'Not starred'} onClick={() => toggleThreadStar(t)}>
                                <Star size={18} fill={t.starred ? 'currentColor' : 'none'} />
                              </button>
                            </span>
                            <span className="gm-row__avatar"><Avatar who={isSentLike ? m.to_first : m.from} size={36} /></span>
                            <span className="gm-row__who" title={isSentLike ? m.to_first?.email : m.from?.email}>
                              {people}{t.items.length > 1 ? <span className="gm-row__n"> {t.items.length}</span> : null}
                            </span>
                            <span className="gm-row__text">
                              <span className="gm-row__subject">{m.subject}</span>
                              {m.snippet ? <span className="gm-row__snip"><span className="gm-row__dash"> – </span>{m.snippet}</span> : null}
                            </span>
                            <span className="gm-row__end">
                              {t.attach ? <Paperclip size={14} className="gm-row__clip" aria-label="Has attachments" /> : null}
                              <span className="gm-row__date">{formatMailDate(m.date)}</span>
                            </span>
                            <span className="gm-row__hover" onClick={(e) => e.stopPropagation()}>
                              {role !== 'archive' ? <button type="button" className="gm-iconbtn" title="Archive" aria-label="Archive" onClick={() => void moveTo(t.uids, 'archive')}><Archive size={18} /></button> : null}
                              <button type="button" className="gm-iconbtn" title="Delete" aria-label="Delete" onClick={() => void remove(t.uids)}><Trash2 size={18} /></button>
                              {t.unread
                                ? <button type="button" className="gm-iconbtn" title="Mark as read" aria-label="Mark as read" onClick={() => void setSeen(t.uids, true)}><MailOpen size={18} /></button>
                                : <button type="button" className="gm-iconbtn" title="Mark as unread" aria-label="Mark as unread" onClick={() => void setSeen(t.uids, false)}><Mail size={18} /></button>}
                            </span>
                          </div>
                        )
                      })}
              </div>
            </section>
          )}
        </main>
      </div>

      {moveFor ? (
        <div className="gm-sheet-backdrop" onClick={() => setMoveFor(null)}>
          <div className="gm-movemenu" role="dialog" aria-label="Move to" onClick={(e) => e.stopPropagation()}>
            <div className="gm-movemenu__title">Move to</div>
            {moveTargets.length ? moveTargets.map((f) => {
              const Icon = FOLDER_ICONS[f.role]
              return (
                <button key={f.path} type="button" onClick={() => { const uids = moveFor; setMoveFor(null); void moveTo(uids, f.path) }}>
                  <Icon size={16} /> {folderLabel(f)}
                </button>
              )
            }) : <p className="gm-muted" style={{ padding: '8px 12px' }}>No other folders.</p>}
          </div>
        </div>
      ) : null}

      {draft ? (
        <MailCompose
          draft={draft}
          from={account.email}
          onClose={() => setDraft(null)}
          onQueued={(mail, written) => { setDraft(null); onQueued(mail, written) }}
          onDraftSaved={draftsChanged}
        />
      ) : null}
    </div>
  )
}

/** HTML mail is shown in a sandboxed frame: no scripts, links open in a new tab. */
function MessageBody({ message }: { message: MailMessage }) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(400)
  const srcDoc = useMemo(() => message.html
    ? `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>body{margin:0;padding:4px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1e293b;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${message.html}</body></html>`
    : null, [message.html])

  if (!srcDoc) return <pre className="tb-text">{message.text || '(empty message)'}</pre>

  return (
    <iframe
      ref={frameRef}
      className="tb-frame"
      title="Message content"
      sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
      srcDoc={srcDoc}
      style={{ height }}
      onLoad={() => {
        const doc = frameRef.current?.contentDocument
        if (doc) setHeight(Math.max(200, doc.documentElement.scrollHeight + 16))
      }}
    />
  )
}

const ACCOUNT_KEY = 'ncrc_mail_account'
/** How long the page watches a mail that is still on its way; the server goes on without it */
const WATCH_MS = 15 * 60 * 1000
/** How long a mail can be taken back; if the page is closed meanwhile the server sends it */
const UNDO_MS = 10 * 1000

/** Mail: the account menu on top, the chosen account below, and what is being sent in the background */
export function MailPage({ onBack }: { onBack: () => void }) {
  const { user } = useAuth()
  const storageKey = `${ACCOUNT_KEY}_${user?.id ?? ''}`
  const [accounts, setAccounts] = useState<MailAccount[] | null>(null)
  const [canShare, setCanShare] = useState(false)
  const [newBcc, setNewBcc] = useState('')
  const [loadError, setLoadError] = useState('')
  const [currentId, setCurrentId] = useState<number | null>(() => {
    try { return Number(localStorage.getItem(storageKey)) || null } catch { return null }
  })
  /** Account dialog: 'new', or the id to change */
  const [dialog, setDialog] = useState<'new' | number | null>(null)
  const [sends, setSends] = useState<OutboxMail[]>([])
  const [sentCount, setSentCount] = useState(0)
  /** Mails that still wait: calling one's function stops the wait and takes the mail back */
  const undos = useRef(new Map<number, () => void>())
  const [waiting, setWaiting] = useState<Set<number>>(new Set())
  /** Taken back, to be opened again in the account it was written in */
  const [undone, setUndone] = useState<{ accountId: number; draft: MailDraft }[]>([])

  const loadAccounts = useCallback(() => mailApi.accounts()
    .then((res) => {
      setAccounts(res.data)
      setCanShare(res.can_share)
      setNewBcc(res.default_bcc)
      setLoadError('')
    })
    .catch((e: Error) => setLoadError(e.message)), [])
  useEffect(() => { void loadAccounts() }, [loadAccounts])

  // A dispatch letter is always mailed from info@: that mailbox is opened for it (not remembered as the user's choice)
  const dispatchMail = Boolean(MAIL_COMPOSE && 'type' in MAIL_COMPOSE && MAIL_COMPOSE.type === 'dispatch_letter')
  const dispatchAccount = dispatchMail ? accounts?.find((a) => a.email.trim().toLowerCase() === DISPATCH_FROM) ?? null : null
  const [dispatchPicked, setDispatchPicked] = useState(false)
  if (dispatchAccount && !dispatchPicked) {
    setDispatchPicked(true)
    setCurrentId(dispatchAccount.id)
  }
  const current = accounts?.find((a) => a.id === currentId) ?? accounts?.[0] ?? null
  // Before the mailbox below loads anything: every request goes to this account
  setOpenMailAccount(current?.id ?? null)

  const open = (id: number) => {
    setCurrentId(id)
    try { localStorage.setItem(storageKey, String(id)) } catch { /* ignore */ }
  }

  // /mail?quotation=… / ?doc=…: a mail with that document as PDF
  const [prepared, setPrepared] = useState<MailDraft | null>(null)
  const [preparing, setPreparing] = useState(Boolean(MAIL_COMPOSE))
  const [prepareError, setPrepareError] = useState('')
  useEffect(() => {
    if (!MAIL_COMPOSE) return
    const compose = MAIL_COMPOSE
    let wanted = true
    const ready = 'quotationId' in compose
      ? import('../lib/quotationMail').then((m) => m.quotationDraft(compose.quotationId, compose.sign))
      : import('../lib/documentMail').then((m) => m.documentDraft(compose))
    ready
      .then((ready) => { if (wanted) setPrepared(ready) })
      .catch((e: Error) => { if (wanted) setPrepareError(e.message || 'The document could not be prepared.') })
      .finally(() => { if (wanted) setPreparing(false) })
    return () => { wanted = false }
  }, [])
  const preparedOpened = () => {
    setPrepared(null)
    // Reloading this tab must not write the same mail again
    window.history.replaceState(null, '', MAIL_HOME)
  }

  const updateSend = (mail: OutboxMail) => setSends((list) => list.map((m) => (m.id === mail.id ? mail : m)))
  const dropSend = (id: number) => setSends((list) => list.filter((m) => m.id !== id))

  const sendNow = async (queued: OutboxMail, written: MailDraft, accountId: number) => {
    setSends((list) => [...list, queued])
    setWaiting((ids) => new Set(ids).add(queued.id))
    const undo = await new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), UNDO_MS)
      undos.current.set(queued.id, () => { window.clearTimeout(timer); resolve(true) })
    })
    undos.current.delete(queued.id)
    setWaiting((ids) => new Set([...ids].filter((id) => id !== queued.id)))
    if (undo) {
      try {
        await mailApi.cancelOutbox(queued.id)
        dropSend(queued.id)
        setUndone((list) => [...list, { accountId, draft: written }])
        return
      } catch (e) {
        // Below only looks at what becomes of it; it is not sent from here
        window.alert(`The mail could not be taken back. ${(e as Error).message}`)
      }
    }
    const started = Date.now()
    let mail = queued
    // The answer may be lost on the way; what counts is what the server says about the mail
    if (!undo) try { mail = await mailApi.runOutbox(queued.id) } catch { /* ask below */ }
    while ((mail.status === 'queued' || mail.status === 'sending') && Date.now() - started < WATCH_MS) {
      updateSend(mail)
      await new Promise((resolve) => window.setTimeout(resolve, 5000))
      try { mail = await mailApi.outbox(queued.id) } catch { /* try again */ }
    }
    updateSend(mail)
    setSentCount((n) => n + 1)
    if (mail.status === 'sent') window.setTimeout(() => dropSend(mail.id), 6000)
  }

  // Leaving the site while a mail is still being handed over: the server sends it, but the result would not be seen
  const sending = sends.some((m) => m.status === 'queued' || m.status === 'sending')

  // Taken back but not open yet: only this page has it
  useEffect(() => {
    if (!undone.length) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [undone.length])
  const undoneHere = undone.find((u) => u.accountId === current?.id) ?? null

  const backButton = (
    <button type="button" className="gm-back" onClick={onBack} title="Back to NCRC">
      <ArrowLeft size={16} /> <span>NCRC</span>
    </button>
  )
  const accountMenu = accounts && current ? (
    <MailAccountMenu accounts={accounts} current={current} onSwitch={open} onAdd={() => setDialog('new')} onSettings={() => setDialog(current.id)} />
  ) : null

  return (
    <>
      {current ? (
        <Mailbox key={current.id} account={current} backButton={backButton} accountMenu={accountMenu} blocked={dialog !== null} sentCount={sentCount} onQueued={(mail, written) => void sendNow(mail, written, current.id)} prepared={prepared} onPreparedOpened={preparedOpened}
          undone={undoneHere?.draft ?? null} onUndoneOpened={() => setUndone((list) => list.filter((u) => u !== undoneHere))} />
      ) : (
        <div className="gm-app">
          <header className="gm-top">
            <div className="gm-brand">
              <img className="gm-logo" src={`${import.meta.env.BASE_URL}namotech-logo.png`} alt="Namotech Consultancy" />
              <span className="gm-appname">Mail</span>
            </div>
            <span className="tb-spacer" />
            <div className="gm-top__end">{backButton}</div>
          </header>
          <div className="tb-setup">
            <Mail size={40} />
            {loadError ? <p>{loadError}</p> : !accounts ? <p>Loading…</p> : (
              <>
                <h2>No mail account yet</h2>
                <p>{canShare ? 'Add the office mailbox once; everyone with Mail access can then read and send from it here.' : 'Add your own mail account, or ask an administrator to add the office mailbox.'}</p>
                <button type="button" className="btn btn-primary" onClick={() => setDialog('new')}><UserPlus size={15} /> Add account</button>
              </>
            )}
          </div>
        </div>
      )}

      {sends.length || undone.length || preparing || prepareError || (dispatchMail && accounts && !dispatchAccount) ? (
        <div className="tb-sends" role="status">
          {dispatchMail && accounts && !dispatchAccount ? (
            <div className="tb-send tb-send--failed">
              <AlertTriangle size={16} /><span><strong>Dispatch letters are sent from {DISPATCH_FROM}.</strong><small>You cannot use that mailbox in Mail. Ask an admin to give you access.</small></span>
            </div>
          ) : null}
          {preparing ? <div className="tb-send"><Loader2 size={16} className="tb-spin" /><span><strong>Preparing the PDF…</strong></span></div> : null}
          {prepareError ? (
            <div className="tb-send tb-send--failed">
              <AlertTriangle size={16} /><span><strong>The document could not be attached.</strong><small>{prepareError}</small></span>
              <button type="button" aria-label="Close" onClick={() => setPrepareError('')}><X size={14} /></button>
            </div>
          ) : null}
          {undone.map((u, i) => (
            <div key={`undone-${i}`} className="tb-send">
              <AlertTriangle size={16} />
              <span><strong>Not sent</strong> {u.draft.subject || '(no subject)'}<small>{u.accountId === current?.id ? 'It opens when you close the mail you are writing.' : 'It was written in another mail account.'}</small></span>
              {u.accountId !== current?.id ? <button type="button" className="tb-send__undo" onClick={() => open(u.accountId)}>Open</button> : null}
            </div>
          ))}
          {sends.map((m) => (
            <div key={m.id} className={`tb-send tb-send--${m.status}`}>
              {m.status === 'sent' ? <CheckCircle2 size={16} /> : m.status === 'failed' ? <AlertTriangle size={16} /> : <Loader2 size={16} className="tb-spin" />}
              <span>
                <strong>{m.status === 'sent' ? 'Sent' : m.status === 'failed' ? 'Not sent' : m.error ? 'Trying again…' : 'Sending…'}</strong> {m.subject || '(no subject)'}
                {m.status === 'failed' ? <small>{m.error}{m.in_drafts ? ' The mail is in Drafts.' : ' The mail is kept and will be put in Drafts.'}</small> : null}
                {m.status === 'sent' && !m.in_sent ? <small>A copy could not be saved in the Sent folder.</small> : null}
              </span>
              {waiting.has(m.id) ? <button type="button" className="tb-send__undo" onClick={() => undos.current.get(m.id)?.()}>Undo</button> : null}
              {m.status === 'failed' || m.status === 'sent' ? <button type="button" aria-label="Close" onClick={() => dropSend(m.id)}><X size={14} /></button> : null}
            </div>
          ))}
          {sending ? <p className="tb-sends__hint">You can go on working.</p> : null}
        </div>
      ) : null}

      {dialog !== null ? (
        <MailAccountDialog
          key={String(dialog)}
          id={dialog === 'new' ? null : dialog}
          canShare={canShare}
          first={!accounts?.length}
          defaultBcc={newBcc}
          onClose={() => setDialog(null)}
          onSaved={(id) => { setDialog(null); void loadAccounts().then(() => open(id)) }}
          onRemoved={() => { setDialog(null); void loadAccounts() }}
        />
      ) : null}
    </>
  )
}
