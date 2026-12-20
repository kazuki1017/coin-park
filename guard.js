'use strict';

/*
 * 他のサイトの中（iframe）に埋め込まれて、操作を横取りされるのを防ぐ。
 * GitHub Pages では、X-Frame-Options / frame-ancestors のヘッダーを付けられないので、JSで確かめる。
 * 確かめられるまで、本体は、CSS（html:not(.top-ok) body）で、隠してある。埋め込まれていると、隠れたままになる。
 */
if (window.self === window.top) document.documentElement.classList.add('top-ok');
