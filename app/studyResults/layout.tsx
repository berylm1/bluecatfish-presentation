import EditorBar from '@/components/editor/EditorBar';

// Password-protected page (see proxy.ts): the way back to the editor, who unlocked it, and a Lock button (not when printed)
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <EditorBar />
      {children}
    </>
  );
}
