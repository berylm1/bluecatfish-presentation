'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { useListener } from '@/components/canvas/useListener';
import { parseCanvasCommand, findSlide, searchByMeaning } from '@/lib/canvas/commands';
import type { LearnerEmotion } from '@/components/hooks/useEmotionWatcher';
import { learnerHeaders } from '@/lib/learnerSession';
import { CLASSMATES, type ClassmateId } from '@/lib/classmates';
import { lessonText } from '@/lib/canvas/lessonText';
import { DIDNT_CATCH, DIDNT_CATCH_WAIT_MS, LIVE_CLASSMATES, HOLD_MIN_MS } from '@/lib/settings';
import { questionSignal } from '@/lib/confusion';
import { MATE_UNSURE } from '@/lib/lesson/lines';
import { GO_ON, YES, NO, addressed, CONFUSED, HINT_WANTED, MAP_WANTED, ASKS_BACK } from '@/lib/lesson/heard';
import { SPEAKING } from '@/lib/lesson/playing';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { Floor } from '@/components/lesson/hooks/useFloor';
import type { AnythingElse } from '@/components/lesson/hooks/useAnythingElse';
import type { Answers } from '@/components/lesson/hooks/useAnswers';
import type { QuestionBank } from '@/components/lesson/hooks/useQuestionBank';
import type { ClassQuestions } from '@/components/lesson/hooks/useClassQuestions';
import type { SectionCheck } from '@/components/lesson/hooks/useSectionCheck';

/**
 * The learner speaks or types: working out what they meant (a command, an answer to something, a question to the
 * professor or a classmate), and the Hold to ask button.
 */
export function useAsking({ lesson, now, screen, play, conf, chatLog, speech, floor, more, answers, bank, classTalk, section }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; chatLog: ChatLog; speech: Speaking; floor: Floor; more: AnythingElse; answers: Answers; bank: QuestionBank; classTalk: ClassQuestions; section: SectionCheck }) {
  const { slideText, deck, isStatic, started, betterTalk } = lesson;
  const {
    learnerQuestions, mateTalkAt, learnerAskedAt, askTurn, classmateWho, finnCheck, yourTurnRef, resumeAfterTurn, detourBusy, skipTranscript, micRef, hintWanted, mapWanted, finnWaiting,
  } = now;
  const { classmateOnRef, interruptOn } = screen;
  const { tracking, playerRef, variantNow, selfCheck, variant, cues, cuesRef, setVariant, tutor, player, skipLock } = play;
  const { feel, noteStruggle } = conf;
  const { waitingOn, addLine, tutorBusy, tutorBusyRef } = chatLog;
  const { finishThenPause, mateSays, act, simplerStick, playOwn } = speech;
  const { finnVerdict, takeOverFromFinn } = floor;
  const { offerMore, moreNext, endMore, moreMode } = more;
  const { confused, answer, variantMode, variantAfter, showSlide } = answers;
  const { endDetour, lastSaid } = bank;
  const { askClass } = classTalk;
  const { replayOffer, answerReplay, answerSelfCheck } = section;
  // The professor asked "You look puzzled…?" and is waiting for the answer
  const checkIn = useRef<LearnerEmotion | null>(null);
  // The meter's check-in: the box it was about ("yes" counts there, not at the box playing when they answer); null: the camera's
  const checkInFor = useRef<{ slide: number; box: string | null } | null>(null);
  /** "Yes" to "…want me to go over it a different way?" */
  const checkInYes = () => {
    const at = checkInFor.current;
    checkInFor.current = null;
    if (at) { feel('lost', at); confused(undefined, undefined, false); }
    else confused();
  };
  const [askingHelp, setAskingHelp] = useState<LearnerEmotion | null>(null);   // the same, for the Yes / No buttons
  /** How the learner answered a check-in (for the editor's heatmap: offered vs accepted). */
  const checkInAnswered = useCallback((state: LearnerEmotion, answer: 'yes' | 'no' | 'other' | 'none', how: 'voice' | 'button') => {
    tracking.track('tutor_decision', { action: 'checkin', state, answer, how });
    setAskingHelp(null);
  }, [tracking]);

  /**
   * The learner talks to a classmate by name ("Maya, why is that?"): the classmate answers in a sentence or two, from
   * the lesson so far only (written live, checked on the server). They don't know, or the line isn't approved: they
   * pass it to the professor, who answers as usual.
   */
  const askMate = useCallback(async (who: ClassmateId, text: string) => {
    learnerQuestions.current++;
    mateTalkAt.current = Date.now();
    learnerAskedAt.current = Date.now();
    tracking.track('tutor_question', { question: text.slice(0, 300), to: who }, { questions: 1 });
    const quiet = finishThenPause();
    const my = askTurn.current;
    const upTo = playerRef.current.slideIndex;
    let reply: string | null = null;
    let pass = false;   // a guess or an opinion: they hand it to the professor after
    let kind = '';
    try {
      const res = await waitingOn(who, fetch('/api/classmate', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reply: { who, text, slide: slideText(upTo), taught: lessonText({ ...deck, slides: deck.slides.slice(0, upTo + 1) }, 8000) } }), signal: AbortSignal.timeout(10000),
      }));
      const d = res.ok ? await res.json() : null;
      reply = typeof d?.reply === 'string' && d.reply.trim() ? d.reply.trim() : null;
      pass = !!d?.pass;
      kind = typeof d?.kind === 'string' ? d.kind.toLowerCase() : '';
    } catch { /* they pass it to the professor */ }
    await quiet;
    if (my !== askTurn.current) return;   // another question (or a command) came meanwhile
    tracking.track('tutor_decision', { action: 'classmate_live', kind: 'reply', who, used: !!reply, line: (reply ?? '').slice(0, 320), to: text.slice(0, 200), ...(kind ? { reply_kind: kind } : {}) }, reply ? { classmate_turns: 1 } : undefined);
    classmateWho.current.push(who);
    const said = await mateSays(who, reply ?? MATE_UNSURE());
    if (!said || my !== askTurn.current) return;
    if (!reply) { void answer(text, { counted: true }); return; }
    // a guess or an opinion: the professor follows on from what they said (was: only "I don't know" went to him)
    if (pass) {
      const mate = CLASSMATES[who].name;
      void answer(text, { counted: true, note: kind === 'opinion'
        ? `${mate}, a classmate, was asked this and gave an opinion: "${reply}". Answer the learner, and nod to what ${mate} said in a few words (an opinion, not right or wrong).`
        : `${mate}, a classmate, was asked this and guessed: "${reply}". Answer the learner, and start by saying what ${mate} got right (or kindly what wasn't quite right).` });
      return;
    }
    void offerMore(() => playerRef.current.resume());
  }, [deck, tracking, finishThenPause, mateSays, answer, offerMore, slideText, waitingOn, askTurn, classmateWho, learnerAskedAt, learnerQuestions, mateTalkAt, playerRef]);

  const handleText = useCallback((text: string, said = false) => {
    missSeq.current++; missedInARow.current = 0;
    if (isStatic) return;   // (static: nothing to ask or tell; there's no box or mic for it either)
    // Their call on Finn's mistake (a command, like "next", calls it off and is done instead)
    addLine('you', text);
    // "Where am I?": the lesson's map, whatever is going on (a question waiting for them still waits when it's closed)
    if (MAP_WANTED.test(text) && mapWanted.current(said && resumeAfterTurn.current)) return;
    // "Anything else, or shall we go on?": "no" / "go on" carries on; anything else is their next question (or a command)
    // (a few words only: "ok so why do they…" is their next question, not "go on")
    if (moreNext.current) {
      if (text.trim().split(/\s+/).length <= 4 && GO_ON.test(text.trim())) { endMore(true, 'typed'); return; }
      endMore(false, 'typed');
      if (variantNow.current?.variant === 'answer') void endDetour();   // (the answer slide kept up for "Tell me more": it goes)
    }
    if (finnCheck.current) { if (!parseCanvasCommand(text) && !(finnWaiting === 'guess' && ASKS_BACK.test(text))) { finnVerdict(text, 'typed', true); return; } finnVerdict(null, 'typed'); }
    takeOverFromFinn();   // the learner's own question or command during Finn's turn: theirs goes first
    if (replayOffer) {
      // "yes" / "show me" or "no" / "keep going"; anything else (a question) is handled as usual, and the offer stays
      const t = text.trim();
      if (YES.test(t) || /\b(show me|another way|again)\b/i.test(t)) return answerReplay(true, 'said');
      if (NO.test(t) || /\b(next|move on|keep going|continue)\b/i.test(t)) return answerReplay(false, 'said');
    }
    if (selfCheck) {
      const t = text.toLowerCase();
      if (/\b(lost|confus|no\b|nope|didn'?t|don'?t)/.test(t)) return answerSelfCheck('lost', true);
      if (/\b(kind of|kinda|sort of|sorta|a bit|a little|maybe|so so|okay-ish|meh)\b/.test(t)) return answerSelfCheck('kind', true);
      if (/\b(got it|yes|yeah|yep|good|great|easy|fine|sure|understood|next|continue|go on)\b/.test(t)) return answerSelfCheck('got', true);
    }
    const cmd = parseCanvasCommand(text);
    if (variant && variantMode.current === 'narrated') { cues.stop(); setVariant(null); variantAfter.current = null; }
    askTurn.current++;   // (a newer turn: an older question's follow-ups stop)
    // "Give me a hint" in a hands-on box: the next step of its hints
    if (yourTurnRef.current && (!cmd || cmd.kind === 'simplify') && HINT_WANTED.test(text) && hintWanted.current()) return;
    if (!cmd) {
      feel(questionSignal(text));
      lastSaid.current = { text: text.slice(0, 240), at: Date.now() };
      // said to a classmate by name: they answer (not in a hands-on box: the professor's hint is what helps there)
      const to = LIVE_CLASSMATES && classmateOnRef.current && !yourTurnRef.current ? addressed(text) : null;
      if (to) void askMate(to.who, to.text); else askClass(text);
      return;
    }   // (a question: curiosity, unless it asks what something means)
    if (tutorBusy) tutor.cancel();   // a command ends the answer
    const command = (kind: string, patch?: Parameters<typeof tracking.track>[2]) => {
      if (kind.startsWith('next')) feel('skip');   // (skipping ahead: disengagement, not confusion)
      return tracking.track(kind === 'repeat' ? 'repeat_request' : kind === 'simplify' ? 'simplify_request' : 'deck_command', { kind }, patch);
    };
    const p = player;
    // the study's skip lock (as the buttons): nothing unheard is skipped by saying so either
    const ahead = cmd.kind === 'nextClip' ? !playerRef.current.heard
      : cmd.kind === 'nextSlide' ? p.slideIndex + 1 > playerRef.current.furthest()
        : cmd.kind === 'nextTopic';
    // back to where it was (a classmate's turn it was waiting for is over by now; a hands-on box still waits for them)
    const carryOn = () => { if (!yourTurnRef.current) playerRef.current.release(); playerRef.current.resume(); };
    if (skipLock && ahead) { act('cmd_hearFirst', carryOn); return; }
    switch (cmd.kind) {
      case 'nextClip': command('nextClip', { skips: 1 }); act('cmd_nextClip', () => playerRef.current.nextClip()); break;
      case 'nextSlide': command('nextSlide', { skips: 1 }); act('cmd_nextSlide', () => playerRef.current.nextSlide()); break;
      case 'prevSlide':
        command('prevSlide');
        if (p.slideIndex === 0) act('cmd_atStart', () => playerRef.current.repeat());
        else { feel('went_back', { slide: p.slideIndex - 1, box: null }); act('cmd_prevSlide', () => playerRef.current.prevSlide()); }
        break;
      case 'nextTopic':
        command('nextTopic', { skips: 1 });
        act(p.topicIndex >= p.topicCount - 1 ? 'cmd_wrapUp' : 'cmd_nextTopic', () => playerRef.current.nextTopic());
        break;
      case 'repeat': command('repeat', { repeats: 1 }); noteStruggle(); feel('again'); act('cmd_repeat', () => playerRef.current.repeat()); break;
      case 'simplify':
        if (CONFUSED.test(text)) { confused(); break; }   // "you lost me": another way to see it
        command('simplify', { simplify_requests: 1 });
        noteStruggle();
        feel('simpler');
        act('cmd_simplify', () => playerRef.current.simplify());
        simplerStick();
        break;
      case 'showSlide': showSlide(cmd.query); break;
      case 'goTo': {
        const go = (target: number | null) => {
          if (target !== null && skipLock && target > playerRef.current.furthest()) act('cmd_hearFirst', carryOn);
          else if (target !== null) { command('goTo', { jumps: 1 }); act('cmd_goto', () => playerRef.current.goToSlide(target)); }
          else if (cmd.soft) askClass(text);   // "tell me about X": not on a slide, so the professor answers
          else act('cmd_notFound', carryOn);
        };
        const quick = findSlide(deck, cmd.query, p.slideIndex);
        if (quick !== null) go(quick);
        else searchByMeaning(deck, cmd.query).then(go);   // keywords weren't sure: search by meaning
        break;
      }
    }
  }, [askMate, deck, player, act, askClass, confused, showSlide, tutor, tutorBusy, tracking, variant, cues, selfCheck, answerSelfCheck, finnVerdict, replayOffer, answerReplay, noteStruggle, feel, askTurn, classmateOnRef, finnCheck, lastSaid, moreNext, playerRef, setVariant, variantAfter, variantMode, variantNow, yourTurnRef, finnWaiting]);

  /**
   * "Sorry, I didn't catch that" (DIDNT_CATCH): they spoke and no words could be made out. With the mic open it listens
   * again; else they have a moment to hold Ask again, or type. A second time in a row: typing is suggested. Then, or when
   * nothing more comes, the lesson carries on as it did before (was: at once, without a word).
   */
  const missedInARow = useRef(0);
  const missSeq = useRef(0);              // a newer try, or anything typed: the older "didn't catch" is over
  const keepResume = useRef(false);       // the lesson was playing before the turn that wasn't caught
  const sayAgain = useCallback(async () => {
    const n = ++missedInARow.current;
    const my = ++missSeq.current;
    const resume = resumeAfterTurn.current;
    // (someone waits for their answer: Finn, a check-in, "anything else?", a hands-on box. That stays as it is)
    const waited = () => finnCheck.current !== null || moreNext.current !== null || checkIn.current !== null || yourTurnRef.current !== null;
    tracking.track('tutor_decision', { action: 'didnt_catch', again: n > 1 });
    const ok = await playOwn(n === 1 ? 'cue_notHeard' : 'cue_notHeard2');
    if (!ok || my !== missSeq.current) return;
    // (a yes/no they were asked: it listens again too, whatever the setting, as it was listening for that)
    const asked = moreNext.current !== null || checkIn.current !== null;
    if ((interruptOn || asked) && n === 1 && ['idle', 'off'].includes(micRef.current.status)) { keepResume.current = resume; micRef.current.talk(); return; }
    if (!resume) return;
    const carryOn = () => {
      if (my !== missSeq.current || waited()) return;
      // (still typing it: it waits)
      const box = document.activeElement as HTMLInputElement | null;
      if ((box?.tagName === 'INPUT' || box?.tagName === 'TEXTAREA') && box.value.trim()) { setTimeout(carryOn, 3000); return; }
      if (playerRef.current.status === 'paused' && !tutorBusyRef.current && !detourBusy.current && !variantNow.current && !cuesRef.current.saying) playerRef.current.resume();
    };
    setTimeout(carryOn, DIDNT_CATCH_WAIT_MS);
  }, [tracking, playOwn, interruptOn, micRef, finnCheck, moreNext, yourTurnRef, playerRef, tutorBusyRef, detourBusy, variantNow, cuesRef, resumeAfterTurn]);

  // Barge-in: with interruptions on, starting to talk over the professor (or
  // over an answer) makes them finish the sentence, then stop and listen.
  const speakingNow = ['playing', 'loading', 'finishing'].includes(player.status) || tutor.speaking;
  const { status: micStatus, talk, levelRef } = useListener({
    armed: interruptOn && started,
    bargeActive: speakingNow,
    onListenStart: () => {
      missSeq.current++;
      resumeAfterTurn.current = keepResume.current || playerRef.current.status !== 'paused' || checkIn.current !== null;
      keepResume.current = false;
      // (while answers to class questions are being given, a noise as the answer is still being written doesn't
      // cancel it: was the answer slide left up on "…". Words they actually say still take over, as a new question)
      const takeOver = () => {
        if (tutor.speaking || (tutor.thinking && !detourBusy.current)) tutor.finishSentence();
        else if (SPEAKING.includes(playerRef.current.status)) {
          tracking.track('barge_in', {}, { barge_ins: 1 });
          playerRef.current.interrupt();
        }
      };
      // Hold to talk: the professor stops only once it's a real hold (a tap by mistake doesn't cut him off)
      const wait = heldSince.current ? HOLD_MIN_MS - (Date.now() - heldSince.current) : 0;
      if (wait > 0) { setTimeout(() => { if (heldSince.current) takeOver(); }, wait); return; }
      takeOver();
    },
    onTranscript: (text, missed) => {
      if (skipTranscript.current) { skipTranscript.current = false; return; }
      if (text) missedInARow.current = 0;
      // (not over an answer, an answer slide or a line being said; twice in a row is enough)
      else if (DIDNT_CATCH && betterTalk && missed === 'unclear' && missedInARow.current < (moreNext.current || checkIn.current ? 1 : 2) && !tutorBusyRef.current && !detourBusy.current
        && !variantNow.current && !cuesRef.current.saying) { void sayAgain(); return; }
      else missedInARow.current = 0;
      if (text && finnCheck.current && !parseCanvasCommand(text) && !MAP_WANTED.test(text) && !(finnWaiting === 'guess' && ASKS_BACK.test(text))) { finnVerdict(text, 'voice'); return; }   // their call on Finn's mistake
      const asked = checkIn.current;
      checkIn.current = null;
      if (asked) checkInAnswered(asked, !text ? 'none' : YES.test(text.trim()) ? 'yes' : NO.test(text.trim()) ? 'no' : 'other', 'voice');
      if (asked && text && YES.test(text.trim())) {
        // "Want me to go over that a different way?" → yes
        if (asked === 'confused') checkInYes();
        else act('cmd_nextSlide', () => playerRef.current.nextSlide());
        return;
      }
      // "Anything else…?" and nothing said: on with the lesson (waiting for their next question: it stays)
      if (!text && moreNext.current) { if (moreMode.current === 'asked') endMore(true, 'voice'); return; }
      if (text) handleText(text, true);
      // nothing usable (a cough, silence, no answer to a check-in): carry on
      // (not under answer slides, or a helper: the lesson would play over them)
      else if (resumeAfterTurn.current && !tutor.thinking && !detourBusy.current && !variantNow.current) playerRef.current.resume();
    },
  });
  micRef.current = { status: micStatus, talk };
  // Hold to talk (the Ask button): listening while held; let go to send. Shorter than HOLD_MIN_MS: what was heard is
  // dropped (a tap by mistake isn't a question) and "Hold to talk" shows
  const heldSince = useRef(0);
  const [holdHint, setHoldHint] = useState<string | null>(null);
  // The microphone's permission ('prompt': the browser will ask, on the first press; that press isn't a tap by mistake)
  const micPermission = useRef<string>('unknown');
  useEffect(() => {
    let status: PermissionStatus | null = null;
    const set = () => { micPermission.current = status?.state ?? 'unknown'; };
    navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((s) => { status = s; set(); s.addEventListener('change', set); }).catch(() => {});
    return () => status?.removeEventListener('change', set);
  }, []);
  const holdHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressAsk = () => {
    if (micRef.current.status === 'processing') return;
    if (micRef.current.status === 'listening' && !heldSince.current) { talk(); return; }   // (already listening on its own: that turn is sent)
    heldSince.current = Date.now();
    setHoldHint(null);
    talk({ hold: true });
  };
  const releaseAsk = () => {
    if (!heldSince.current) return;
    const held = Date.now() - heldSince.current;
    heldSince.current = 0;
    if (held >= HOLD_MIN_MS) { talk(); return; }   // let go: send what was said
    // a tap: nothing is sent (the turn, if it began, is ended and its words dropped; if not, it's called off)
    talk({ drop: true });
    // (the browser asking for the microphone took the press: not a tap by mistake, so a different word)
    const asking = micPermission.current === 'prompt' && micRef.current.status !== 'listening';
    tracking.track('tutor_decision', { action: asking ? 'ask_permission' : 'ask_tap' });
    setHoldHint(asking ? 'Allow the microphone, then hold Ask again' : 'Hold to talk: press, say it, let go');
    if (holdHintTimer.current) clearTimeout(holdHintTimer.current);
    holdHintTimer.current = setTimeout(() => setHoldHint(null), asking ? 6000 : 2500);
  };

  return {
    checkIn, checkInFor, checkInYes, askingHelp, setAskingHelp, checkInAnswered, handleText, micStatus, talk, levelRef, holdHint, pressAsk,
    releaseAsk,
  };
}
export type Asking = ReturnType<typeof useAsking>;
