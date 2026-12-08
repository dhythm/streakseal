import Link from 'next/link';

export default function ProfileNotFound() {
  return (
    <section className="section">
      <div className="sectionhead">
        <h2>プロフィールが見つかりません</h2>
      </div>
      <Link href="/discover">みんなの挑戦に戻る</Link>
    </section>
  );
}
