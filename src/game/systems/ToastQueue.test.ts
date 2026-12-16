import { describe, expect, it } from 'vitest';
import { ToastQueue } from './ToastQueue';

describe('ToastQueue', () => {
  it('puts messages that appear together in different lanes, never one on another', () => {
    const q = new ToastQueue(6);
    q.push('Biscuit is fonder of the café!');
    q.push('Biscuit would love to stay!');
    q.push('Tofu says they will be back!');
    const s = q.tick(0);
    expect(s.map((x) => x.lane)).toEqual([0, 1, 2]);
  });
  it('a message with several lines takes that many lanes, and what follows goes below it', () => {
    const q = new ToastQueue(6);
    q.push('Café level 2!\nElders may visit\nroom for 3 cats');
    q.push('a small one');
    const s = q.tick(0);
    expect(s[0]).toMatchObject({ lane: 0, item: { span: 3 } });
    expect(s[1].lane).toBe(3);
  });
  it('lanes free up when a message has had its time, and are reused', () => {
    const q = new ToastQueue(2);
    q.push('one', 1000);
    q.push('two', 1000);
    q.push('three', 1000);
    expect(q.tick(0).map((x) => x.item.text)).toEqual(['one', 'two']);
    expect(q.pending).toBe(1);
    expect(q.tick(999)).toEqual([]); // still full
    expect(q.tick(1000).map((x) => x.item.text)).toEqual(['three']);
    expect(q.pending).toBe(0);
  });
  it('waiting messages keep their order, and a big one is not overtaken by a small one behind it', () => {
    const q = new ToastQueue(3);
    q.push('a', 1000);
    q.push('big\nbig\nbig', 1000); // needs all three lanes
    q.push('c', 1000);
    expect(q.tick(0).map((x) => x.item.text)).toEqual(['a']);
    expect(q.tick(500)).toEqual([]); // the big one holds back c
    const later = q.tick(1000);
    expect(later.map((x) => x.item.text)).toEqual(['big\nbig\nbig']);
    expect(q.tick(2000).map((x) => x.item.text)).toEqual(['c']);
  });
  it('a message longer than the whole stack is cut down to fit it', () => {
    const q = new ToastQueue(2);
    q.push('1\n2\n3\n4');
    expect(q.tick(0)[0].item.span).toBe(2);
  });
  it('shows nothing when there is nothing to show', () => {
    expect(new ToastQueue().tick(0)).toEqual([]);
  });
});
