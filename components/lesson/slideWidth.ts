'use client';

// (the two sizes are set in globals.css: wider on a phone, taller on a phone turned sideways)
// (--slide-max-w is narrower with the class chat beside the slide; --peek-h is the chat's latest line under the slide)
export const SLIDE_WIDTH = 'min(var(--slide-max-w, 88vw), calc((100vh - var(--slide-chrome, 190px) - var(--peek-h, 0px)) * 16 / 9))';
