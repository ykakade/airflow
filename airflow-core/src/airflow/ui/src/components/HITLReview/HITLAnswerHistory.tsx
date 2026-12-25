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
import { Box, Heading, Table } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import { useTaskInstanceServiceGetHitlAnswers } from "openapi/queries";
import type { HITLDetailHistory, TaskInstanceHistoryResponse } from "openapi/requests/types.gen";

import Time from "src/components/Time";

type HITLAnswerHistoryProps = {
  readonly hitlDetail: {
    task_instance: TaskInstanceHistoryResponse;
  } & Omit<HITLDetailHistory, "task_instance">;
};

export const HITLAnswerHistory = ({ hitlDetail }: HITLAnswerHistoryProps) => {
  const { t: translate } = useTranslation("hitl");
  const { task_instance: taskInstance } = hitlDetail;
  const params = {
    dagId: taskInstance.dag_id,
    dagRunId: taskInstance.dag_run_id,
    mapIndex: taskInstance.map_index,
    regionId: taskInstance.region_id,
    regionIndex: taskInstance.region_index,
    taskId: taskInstance.task_id,
    tryNumber: taskInstance.try_number,
  };
  const { data } = useTaskInstanceServiceGetHitlAnswers(params, [
    params,
    // The list only changes when the task asks again or the current request is answered.
    hitlDetail.created_at,
    hitlDetail.responded_at,
  ]);
  const answers = data?.hitl_answers ?? [];

  // The form already shows the answer to the current request.
  if (answers.every((answer) => answer.created_at === hitlDetail.created_at)) {
    return undefined;
  }

  return (
    <Box data-testid="hitl-answer-history" mt={4}>
      <Heading py={2} size="sm">
        {translate("answers.title")}
      </Heading>
      <Table.Root striped>
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeader>{translate("subject")}</Table.ColumnHeader>
            <Table.ColumnHeader>{translate("response.optionsLabel")}</Table.ColumnHeader>
            <Table.ColumnHeader>{translate("response.responded_by_user_name")}</Table.ColumnHeader>
            <Table.ColumnHeader>{translate("response.received")}</Table.ColumnHeader>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {answers.map((answer) => (
            <Table.Row key={answer.created_at}>
              <Table.Cell>{answer.subject}</Table.Cell>
              <Table.Cell>{(answer.chosen_options ?? []).join(", ")}</Table.Cell>
              <Table.Cell>{answer.responded_by_user?.name ?? translate("answers.timedOut")}</Table.Cell>
              <Table.Cell>
                <Time datetime={answer.responded_at} />
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Box>
  );
};
