# Licensed to the Apache Software Foundation (ASF) under one
# or more contributor license agreements.  See the NOTICE file
# distributed with this work for additional information
# regarding copyright ownership.  The ASF licenses this file
# to you under the Apache License, Version 2.0 (the
# "License"); you may not use this file except in compliance
# with the License.  You may obtain a copy of the License at
#
#   http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing,
# software distributed under the License is distributed on an
# "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
# KIND, either express or implied.  See the License for the
# specific language governing permissions and limitations
# under the License.

from __future__ import annotations

import datetime
from typing import TYPE_CHECKING

from dateutil.relativedelta import relativedelta

from airflow._shared.timezones.timezone import convert_to_utc, make_aware
from airflow.exceptions import AirflowTimetableInvalid

if TYPE_CHECKING:
    from pendulum import DateTime


class DeltaMixin:
    """Mixin to provide interface to work with timedelta and relativedelta."""

    def __init__(self, delta: datetime.timedelta | relativedelta) -> None:
        self._delta = delta

    def __eq__(self, other: object) -> bool:
        """
        Return if the offsets match.

        This is only for testing purposes and should not be relied on otherwise.
        """
        from airflow.serialization.encoders import coerce_to_core_timetable

        if not isinstance(other := coerce_to_core_timetable(other), type(self)):
            return NotImplemented
        return self._delta == other._delta

    def __hash__(self):
        return hash(self._delta)

    @property
    def summary(self) -> str:
        return str(self._delta)

    def validate(self) -> None:
        now = datetime.datetime.now()
        if (now + self._delta) <= now:
            raise AirflowTimetableInvalid(f"schedule interval must be positive, not {self._delta!r}")

    def _get_next(self, current: DateTime) -> DateTime:
        return convert_to_utc(current + self._delta)

    def _get_prev(self, current: DateTime) -> DateTime:
        return convert_to_utc(current - self._delta)

    def _align_to_next(self, current: DateTime) -> DateTime:
        return current

    def _align_to_prev(self, current: DateTime) -> DateTime:
        return current


class AnchoredGrid:
    """
    Points in time at a fixed distance from an anchor: ``anchor + k * delta`` for any integer ``k``.

    Every point is calculated from the anchor, not from the point before it, so
    the grid never drifts. Days, weeks, months, and years are counted on the
    calendar in the anchor's timezone, and keep the anchor's wall-clock time
    across DST changes. A delta that is not a whole number of days counts
    elapsed time instead, so consecutive points are always the same time apart.
    """

    # Only used to guess the index of a point; the guess is then corrected.
    _AVERAGE_DAYS_PER_MONTH = 30.436875

    def __init__(self, anchor: DateTime, delta: datetime.timedelta | relativedelta) -> None:
        self._anchor = anchor
        self._months, self._remainder = self._split_delta(delta)

    @staticmethod
    def _split_delta(delta: datetime.timedelta | relativedelta) -> tuple[int, datetime.timedelta]:
        """Split a delta into calendar months, and a timedelta for everything else."""
        if isinstance(delta, datetime.timedelta):
            months, remainder = 0, delta
        else:
            if (
                any(
                    getattr(delta, name) is not None
                    for name in ("year", "month", "day", "weekday", "hour", "minute", "second", "microsecond")
                )
                or delta.leapdays
            ):
                raise AirflowTimetableInvalid(
                    f"anchor only supports a relativedelta with relative values, not {delta!r}"
                )
            months = delta.years * 12 + delta.months
            remainder = datetime.timedelta(
                days=delta.days,
                hours=delta.hours,
                minutes=delta.minutes,
                seconds=delta.seconds,
                microseconds=delta.microseconds,
            )
        zero = datetime.timedelta()
        if months < 0 or remainder < zero or (not months and not remainder):
            raise AirflowTimetableInvalid(f"schedule interval must be positive, not {delta!r}")
        if months and remainder % datetime.timedelta(days=1):
            raise AirflowTimetableInvalid(
                f"anchor does not support months or years combined with a part of a day: {delta!r}"
            )
        return months, remainder

    def _point(self, index: int) -> DateTime:
        if not self._months and self._remainder % datetime.timedelta(days=1):
            return convert_to_utc(convert_to_utc(self._anchor) + index * self._remainder)
        # Do the math on a naive datetime, so it moves on the calendar in the anchor's timezone.
        wall_clock = datetime.datetime.combine(self._anchor.date(), self._anchor.time())
        wall_clock += relativedelta(months=index * self._months) + index * self._remainder
        return convert_to_utc(make_aware(wall_clock, self._anchor.tzinfo))

    def _index_at_or_before(self, moment: DateTime) -> int:
        """Find the last index with a point not later than *moment*."""
        average = datetime.timedelta(days=self._months * self._AVERAGE_DAYS_PER_MONTH) + self._remainder
        index = int((moment.timestamp() - self._anchor.timestamp()) // average.total_seconds())
        while self._point(index) > moment:
            index -= 1
        while self._point(index + 1) <= moment:
            index += 1
        return index

    def at_or_before(self, moment: DateTime) -> DateTime:
        return self._point(self._index_at_or_before(moment))

    def after(self, moment: DateTime) -> DateTime:
        return self._point(self._index_at_or_before(moment) + 1)

    def before(self, moment: DateTime) -> DateTime:
        # Not simply "index - 1": in a timezone that skipped a calendar day, two points can be equal.
        index = self._index_at_or_before(moment)
        while (point := self._point(index)) >= moment:
            index -= 1
        return point

    def at_or_after(self, moment: DateTime) -> DateTime:
        if (point := self.at_or_before(moment)) == moment:
            return point
        return self.after(moment)
