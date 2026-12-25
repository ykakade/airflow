/*!
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import type * as ReactI18next from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TaskInstanceService } from "openapi/requests/services.gen";
import type { HITLAnswer, HITLDetail, HITLDetailHistory } from "openapi/requests/types.gen";

import { Wrapper } from "src/utils/Wrapper";

import { HITLAnswerHistory } from "./HITLAnswerHistory";
import { HITLReviewDetail } from "./HITLReviewDetail";

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof ReactI18next>()),
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key: string) => key,
  }),
}));

vi.mock("src/pages/HITLTaskInstances/HITLResponseForm.tsx", () => ({
  HITLResponseForm: () => null,
}));

const answer = (overrides: Partial<HITLAnswer>): HITLAnswer => ({
  chosen_options: ["Approve"],
  created_at: "2026-01-01T10:00:00Z",
  options: ["Approve", "Reject"],
  responded_at: "2026-01-01T10:05:00Z",
  responded_by_user: { id: "1", name: "Ana" },
  response_received: true,
  subject: "First approval",
  ...overrides,
});

const first = answer({});
const second = answer({
  chosen_options: ["Reject"],
  created_at: "2026-01-01T11:00:00Z",
  responded_at: "2026-01-01T11:05:00Z",
  responded_by_user: null,
  subject: "Second approval",
});

const hitlDetail = {
  created_at: "2026-01-01T12:00:00Z",
  options: ["Approve", "Reject"],
  responded_at: null,
  subject: "Third approval",
  task_instance: {
    dag_id: "test_dag",
    dag_run_id: "run_1",
    id: "ti-1",
    map_index: 3,
    task_id: "test_task",
    try_number: 2,
  },
} as HITLDetailHistory;

const mockAnswers = (answers: Array<HITLAnswer>) =>
  vi
    .spyOn(TaskInstanceService, "getHitlAnswers")
    .mockResolvedValue({ hitl_answers: answers, total_entries: answers.length });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("HITLAnswerHistory", () => {
  it("lists who answered each request of the try", async () => {
    const getHitlAnswers = mockAnswers([first, second]);

    render(<HITLAnswerHistory hitlDetail={hitlDetail} />, { wrapper: Wrapper });

    const [, firstRow, secondRow] = within(await screen.findByTestId("hitl-answer-history")).getAllByRole(
      "row",
    );

    expect(firstRow).toHaveTextContent("First approvalApproveAna");
    expect(secondRow).toHaveTextContent("Second approvalRejectanswers.timedOut");
    expect(getHitlAnswers).toHaveBeenCalledWith(
      expect.objectContaining({ mapIndex: 3, taskId: "test_task", tryNumber: 2 }),
    );
  });

  it("stays hidden while the current request holds the only answer", async () => {
    const getHitlAnswers = mockAnswers([first]);

    render(<HITLAnswerHistory hitlDetail={{ ...hitlDetail, created_at: first.created_at }} />, {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(getHitlAnswers).toHaveBeenCalled());
    await getHitlAnswers.mock.results[0]?.value;
    expect(screen.queryByTestId("hitl-answer-history")).not.toBeInTheDocument();
  });

  it("reloads when the task asks again", async () => {
    const getHitlAnswers = mockAnswers([first]);
    const { rerender } = render(<HITLAnswerHistory hitlDetail={hitlDetail} />, { wrapper: Wrapper });

    await screen.findByText("First approval");
    getHitlAnswers.mockResolvedValue({ hitl_answers: [first, second], total_entries: 2 });
    rerender(<HITLAnswerHistory hitlDetail={{ ...hitlDetail, created_at: "2026-01-01T13:00:00Z" }} />);

    expect(await screen.findByText("Second approval")).toBeInTheDocument();
  });

  it("is part of the review panel", async () => {
    mockAnswers([first]);

    render(
      <HITLReviewDetail detail={hitlDetail as HITLDetail} onOpenTask={vi.fn()} onResponded={vi.fn()} />,
      { wrapper: Wrapper },
    );

    expect(await screen.findByTestId("hitl-answer-history")).toBeInTheDocument();
  });
});
