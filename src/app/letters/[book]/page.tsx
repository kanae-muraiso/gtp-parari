import Read from "./Read";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ book: string }>;
  searchParams: Promise<{ issue?: string }>;
}) {
  const { book } = await params,
    { issue } = await searchParams;
  if (
    !/^[a-f0-9-]{36}$/i.test(book) ||
    (issue !== undefined &&
      (typeof issue !== "string" || !/^[a-f0-9-]{36}$/i.test(issue)))
  )
    return <p>URLを確認してください。</p>;
  return <Read book={book} issue={issue} key={book + issue} />;
}
