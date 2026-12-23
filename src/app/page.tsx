export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center">
      <h1 className="font-bengali text-5xl font-bold tracking-tight text-foreground">
        Messmeal
      </h1>
      <p className="font-bengali text-lg text-muted-foreground">
        মেসের মিল ও খরচের হিসাব — শীঘ্রই আসছে
      </p>
      <p className="tabular-nums text-sm text-primary">৳59.53</p>
    </main>
  );
}
