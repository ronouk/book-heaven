import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bookmark,
  Cloud,
  Download,
  Headphones,
  Moon,
  Search,
  SlidersHorizontal,
  Smartphone,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import type { CSSProperties } from 'react'

// One accent hue per feature card, so hover tints, borders, and sheens
// differ card to card instead of one flat colour everywhere.
const FEATURE_ACCENTS = [
  '#22C55E',
  '#0EA5E9',
  '#8B5CF6',
  '#14B8A6',
  '#F97316',
  '#F43F5E',
  '#EC4899',
  '#06B6D4',
  '#F59E0B',
  '#6366F1',
  '#84CC16',
]

const FEATURES = [
  {
    icon: BookOpen,
    title: 'A whole library of free stories',
    body: 'Imagine a library where every audiobook is free — that is Book Heaven. We gather classic recordings from LibriVox and the Internet Archive, including beloved Project Gutenberg titles, with a little help from Open Library for covers and catalog details. Thousands of stories, poems, mysteries, and adventures are waiting here, and every single one is genuinely free to enjoy in full. We also keep things tidy: each book has a real author, a proper category, and chapters you can actually follow — no stray voice memos or accidental two-minute clips sneaking in.',
  },
  {
    icon: UserRound,
    title: 'No account? No problem at all',
    body: 'You never have to sign up for anything to listen here. Open a book, press play, and you are in. Browsing the shelves, searching for your next obsession, downloading chapters for a long trip — all of it works happily without an account. Your shelves and listening are still kept privately on this device, and the moment you sign in, your library and stats move into your account and start syncing everywhere.',
  },
  {
    icon: Cloud,
    title: 'Sign in, and take your library everywhere',
    body: 'Prefer one library that follows you? Sign in with Google (purely optional) and your shelves, your exact spot in every story, your listening history, and your goals travel with you — start a chapter on your phone, finish it on your laptop. And if you have already been reading as a guest, don’t worry for a second: the moment you sign in, everything you saved on this device moves into your account and merges in neatly.',
  },
  {
    icon: Search,
    title: 'Find your next book in seconds',
    body: 'Chasing a half-remembered title? Type a title, an author, or a few keywords into the search bar and watch the good stuff surface. We quietly filter out the noise, so finished books come first — and the odd creator-less upload only appears once we are sure it is a real book worth your ears. On each book page you will find the cover, how long the whole journey takes, and a chapter list you can search through when a story runs to dozens of chapters.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Browse it your way',
    body: 'Whether you know exactly what you crave or you are wandering for inspiration, browsing bends to your mood. Wander the full catalog, pick a genre chip like Mystery & Thriller or Poetry, filter by source or language, then sort by what people love most, what is newest, A to Z, or even by runtime — perfect for “I have forty minutes and want something short (but not too short).” Keep scrolling and more books happily roll in, and we will always tell you honestly when the shelf runs out.',
  },
  {
    icon: Bookmark,
    title: 'Your own cozy bookshelf',
    body: 'Every reader needs a place for the books they mean to read someday. My Library gives you three shelves: Want to Read for that growing someday-pile, Currently Reading for the story living in your ears right now, and Finished Reading for the ones you loved your way through. You can move books yourself whenever you like — or simply press play and watch life happen: start listening and a book joins Currently Reading on its own, finish the final chapter and it settles proudly into Finished. Little badges on the covers remind you where everything stands. Sign in, and those shelves are saved to your account — preserved and in sync on every device you use.',
  },
  {
    icon: Headphones,
    title: 'A player made for long, lovely listens',
    body: 'This is where the magic happens. Play any chapter with one tap, hop back 15 or forward 30 seconds when life interrupts, jump between chapters, or drag the seek bar to the exact moment. Running low on evening? The sleep timer drifts you off after 15, 30, 45, or 60 minutes — or gently stops at chapter’s end. Speed things up to 2.5× for a busy day or slow down to savor every word. Close the player and it shrinks into a mini-player that follows you around the app, answers to your lock screen and media keys, and — best of all — remembers precisely where you left off.',
  },
  {
    icon: Download,
    title: 'Take your stories anywhere',
    body: 'No signal? No problem. Download a single chapter for the commute or the whole audiobook for the journey, right inside the app. You will see the button fill up as it goes, you can cancel whenever you change your mind, and chapters already saved stay saved. Changed your mind about keeping them? Deleting a chapter is just as easy and frees your space instantly.',
  },
  {
    icon: BarChart3,
    title: 'Watch your listening streak grow',
    body: 'Here is a little nudge we think you will enjoy: listen for at least ten minutes a day and your streak stays alive, one flame-lit day at a time. Set a gentle daily goal or a yearly “books finished” challenge, then peek at your statistics to see a full year of listening light up — minutes per month, books finished by year, the genres you gravitate toward, and the authors who keep you company. Stats are saved in your account, so they stay preserved and up to date on every device you sign in on. And on the homepage, a Continue Listening card is always there, ready to drop you back into your story mid-sentence.',
  },
  {
    icon: Moon,
    title: 'Easy on your eyes, day or night',
    body: 'Golden hour novel in bright sunlight? Light mode has you. Chapter twelve at 1 a.m.? Tap the moon in the header and settle into a calm dark theme. Your choice is remembered, so the app simply looks the way you like it, every time you come back.',
  },
  {
    icon: Smartphone,
    title: 'Lives on your home screen',
    body: 'Book Heaven installs like a real app — just choose “Install app” when your browser offers it. No app store, no downloads folder full of clutter: it opens full-screen from your home screen, feels right at home on phones, tablets, laptops, and desktops alike, and keeps your downloaded chapters close at hand even when you are offline.',
  },
]

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <section className="pt-4 pb-2 text-center md:pt-8">
        <Logo className="mx-auto h-16 text-accent" />
        <h1 className="mt-4 font-serif text-3xl sm:text-4xl font-bold md:text-5xl">About Book Heaven</h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-secondary">
          Welcome to your cozy corner of classic stories. Book Heaven gathers thousands of free public-domain
          audiobooks — read aloud by generous volunteers and lovingly preserved — and wraps them in a warm little
          app with a bookshelf for your reading life, a player made for long listens, and gentle stats that cheer
          your habit along. No fees, no locked shelves, and no account standing between you and your next chapter.
          Come in, press play, and stay a while.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/browse"
            className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center gap-1.5 rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
          >
            Browse the catalog <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/library"
            className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center rounded-full border border-subtle bg-surface px-4 sm:px-6 text-sm font-semibold text-primary transition hover:bg-elevated"
          >
            My Library
          </Link>
          <Link
            to="/stats"
            className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center rounded-full border border-subtle bg-surface px-4 sm:px-6 text-sm font-semibold text-primary transition hover:bg-elevated"
          >
            Statistics
          </Link>
        </div>
      </section>

      <section className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Features">
        {FEATURES.map((feature, index) => {
          const accent = FEATURE_ACCENTS[index % FEATURE_ACCENTS.length]
          return (
            <article
              key={feature.title}
              style={{ '--card-accent': accent } as CSSProperties}
              className="card-sheen group relative overflow-hidden rounded-2xl border border-subtle bg-surface p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="flex items-center gap-3">
                <span
                  style={{
                    color: accent,
                    backgroundColor: `color-mix(in srgb, ${accent} 14%, transparent)`,
                  }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                >
                  <feature.icon className="h-5 w-5" />
                </span>
                <h2 className="font-serif text-lg leading-snug font-bold">{feature.title}</h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-secondary">{feature.body}</p>
            </article>
          )
        })}
      </section>

      <section
        style={{ '--card-accent': '#22C55E' } as CSSProperties}
        className="card-sheen relative mt-8 overflow-hidden rounded-2xl border border-subtle bg-surface p-5 text-center transition-colors duration-300"
      >
        <h2 className="font-serif text-xl font-bold">Free forever, because the stories are</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-secondary">
          Every recording here was made by volunteers who believe great stories belong to everyone, and preserved
          by the Internet Archive for readers everywhere. So go ahead — press play on anything that catches your
          eye. Your shelf, your streak, and your next chapter are already waiting for you.
        </p>
      </section>
    </div>
  )
}
