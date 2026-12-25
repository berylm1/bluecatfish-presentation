import AddToKnowledge from '@/components/knowledge/AddToKnowledge';

// /textIngest: a document into a knowledge base (editors only: lib/editorAuth.ts)
export default function Page() {
  return <AddToKnowledge kind="text" />;
}
