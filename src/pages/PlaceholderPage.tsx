export default function PlaceholderPage({ title, step }: { title: string; step: string }) {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-start gap-2 py-16">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold">{title}</h1>
      <p className="text-secondary">{step}</p>
    </section>
  )
}
