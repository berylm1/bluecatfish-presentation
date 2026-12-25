import AddToKnowledge from '@/components/knowledge/AddToKnowledge';

// /imageIngest: a picture into a knowledge base's library (editors only: lib/editorAuth.ts)
export default function Page() {
  return <AddToKnowledge kind="picture" />;
}
