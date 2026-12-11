import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import LoginPage from '@/pages/LoginPage/LoginPage';
import * as authService from '@/services/authService';
import { useAuthStore } from '@/stores/authStore';

// 진짜 Supabase를 부르지 않게 authService를 가짜로 바꿔요. 모양은 진짜와 같아요.
vi.mock('@/services/authService', () => ({
  getSessionUser: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  onSessionChange: vi.fn(),
}));

let container;
let root;

const render = () =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>,
    ),
  );

// React가 값 바뀜을 알아채도록 input의 원래 setter로 넣고 input 이벤트를 보내요.
function typeInto(input, value) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setValue.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function submitLogin() {
  await act(async () => {
    typeInto(container.querySelector('#login-email'), 'seojin@demo.local');
    typeInto(container.querySelector('#login-password'), 'password');
  });
  await act(async () => {
    container.querySelector('button[type="submit"]').click();
  });
}

const heading = () => container.querySelector('h2')?.textContent;
const button = (label) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent === label);

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  useAuthStore.getState().reset();
  useAuthStore.setState({ status: 'anonymous' });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.resetAllMocks();
});

test('로그인이 526으로 실패하면 폼 대신 서버 에러 카드를 보여 줘요(#327)', async () => {
  vi.mocked(authService.signInWithPassword).mockRejectedValue({ status: 526 });
  await render();

  await submitLogin();

  expect(heading()).toBe('서버가 잠시 응답하지 않아요');
  expect(container.querySelector('form')).toBeNull();
});

test('[다시 시도]를 누르면 카드가 닫히고 로그인 폼으로 돌아가요', async () => {
  vi.mocked(authService.signInWithPassword).mockRejectedValue({ status: 526 });
  await render();
  await submitLogin();

  await act(async () => button('다시 시도').click());

  expect(heading()).toBeUndefined();
  expect(container.querySelector('form')).not.toBeNull();
  expect(authService.signInWithPassword).toHaveBeenCalledTimes(1);
});

test('비밀번호가 틀리면(400) 카드 없이 폼 아래 한 줄로 알려요', async () => {
  vi.mocked(authService.signInWithPassword).mockRejectedValue({
    code: 'invalid_credentials',
    status: 400,
  });
  await render();

  await submitLogin();

  expect(heading()).toBeUndefined();
  expect(container.querySelector('[role="alert"]').textContent).toBe(
    '이메일 또는 비밀번호가 맞지 않아요',
  );
});
