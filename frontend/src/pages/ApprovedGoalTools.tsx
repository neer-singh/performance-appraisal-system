import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Section } from '@/components/ui/Shell';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Form';
import { Modal, Flex, Grid, Select } from '@/components/ui';
import { DATE_ORDER_MESSAGE, GOAL_CATEGORIES } from '@/lib/goalOptions';
import type { KraDto } from '@/types/api';

export type GoalFields = {
  title: string;
  category: string;
  description: string;
  performanceMeasure: string;
  startDate: string;
  endDate: string;
};

const EMPTY_GOAL: GoalFields = {
  title: '',
  category: '',
  description: '',
  performanceMeasure: '',
  startDate: '',
  endDate: '',
};

function GoalFieldsForm({
  values,
  handleChangeValues,
}: {
  values: GoalFields;
  handleChangeValues: (next: GoalFields) => void;
}) {
  const handleChangeGoalTitle = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleChangeValues({ ...values, title: event.target.value });
  };
  const handleChangeGoalCategory = (category: string) => {
    handleChangeValues({ ...values, category });
  };
  const handleChangeGoalDescription = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    handleChangeValues({ ...values, description: event.target.value });
  };

  const handleChangeGoalMeasure = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleChangeValues({ ...values, performanceMeasure: event.target.value });
  };

  const handleChangeStartDate = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleChangeValues({ ...values, startDate: event.target.value });
  };
  const handleChangeEndDate = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleChangeValues({ ...values, endDate: event.target.value });
  };

  return (
    <Flex direction="col" gap="2">
      <span className="pp-field-label">Goal title</span>
      <Input
        value={values.title}
        onChange={handleChangeGoalTitle}
        placeholder="Goal title"
        aria-label="New goal title"
      />
      <span className="pp-field-label">Focus Area</span>
      <Select
        options={[...GOAL_CATEGORIES]}
        value={values.category}
        onValueChange={handleChangeGoalCategory}
        placeholder="Choose focus area"
        aria-label="New goal focus area"
      />
      <span className="pp-field-label">Description</span>
      <Textarea
        value={values.description}
        onChange={handleChangeGoalDescription}
        rows={2}
        placeholder="Describe the goal and why it matters..."
        aria-label="New goal description"
      />
      <span className="pp-field-label">Performance Measure</span>
      <Input
        value={values.performanceMeasure}
        onChange={handleChangeGoalMeasure}
        maxLength={500}
        placeholder="Performance measure (e.g., 99.9% uptime)"
        aria-label="New goal performance measure"
      />
      <Grid cols="1-sm-2" gap="4">
        <Flex direction="col" gap="1">
          <span className="pp-field-label">Start date</span>
          <Input
            type="date"
            value={values.startDate}
            onChange={handleChangeStartDate}
            aria-label="New goal start date"
          />
        </Flex>
        <Flex direction="col" gap="1">
          <span className="pp-field-label">End date</span>
          <Input
            type="date"
            value={values.endDate}
            min={values.startDate}
            onChange={handleChangeEndDate}
            aria-label="New goal end date"
          />
        </Flex>
      </Grid>
      {!datesInOrder(values) && <p className="pp-hint-xs">{DATE_ORDER_MESSAGE}</p>}
    </Flex>
  );
}

const datesInOrder = (v: GoalFields) => !v.startDate || !v.endDate || v.endDate >= v.startDate;

const isComplete = (v: GoalFields) =>
  Boolean(
    v.title.trim() && v.category && v.description.trim() && v.startDate && v.endDate && datesInOrder(v),
  );

/** Lets the employee add a new goal at any time, even after the plan is approved. */
export function AddGoalCard({
  handleAddGoal,
  isAdding,
}: {
  handleAddGoal: (values: GoalFields) => Promise<boolean>;
  isAdding: boolean;
}) {
  const [values, setValues] = useState<GoalFields>(EMPTY_GOAL);

  const handleSubmitNewGoal = async () => {
    if (await handleAddGoal(values)) {
      setValues(EMPTY_GOAL);
    }
  };

  return (
    <Section
      title="Add a goal"
      description="You can add a goal at any time. It can be edited until your manager approves it."
      data-testid="add-goal-card"
    >
      <GoalFieldsForm values={values} handleChangeValues={setValues} />
      <Flex justify="end">
        <Button disabled={!isComplete(values) || isAdding} onClick={handleSubmitNewGoal}>
          <Plus className="pp-icon-sm" /> {isAdding ? 'Adding...' : 'Add goal'}
        </Button>
      </Flex>
    </Section>
  );
}

/** Per-goal change flow: ask the manager, wait, then edit once approved. */
export function GoalChangeCell({
  kra,
  isBusy,
  handleRequestChange,
  handleEditGoal,
}: {
  kra: KraDto;
  isBusy: boolean;
  handleRequestChange: (kraId: string, reason: string) => Promise<boolean>;
  handleEditGoal: (kraId: string, values: GoalFields) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [values, setValues] = useState<GoalFields>({
    title: kra.title,
    category: kra.category ?? '',
    description: kra.description ?? '',
    performanceMeasure: kra.performanceMeasure ?? '',
    startDate: kra.startDate ?? '',
    endDate: kra.endDate ?? '',
  });

  const handleOpenChange = () => {
    setOpen(true);
  };
  const handleCloseChange = () => {
    setOpen(false);
  };
  const handleChangeReason = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setReason(event.target.value);
  };
  const handleSendRequest = async () => {
    if (kra.id && (await handleRequestChange(kra.id, reason))) {
      setOpen(false);
      setReason('');
    }
  };
  const handleSaveChange = async () => {
    if (kra.id && (await handleEditGoal(kra.id, values))) {
      setOpen(false);
    }
  };

  const status = kra.editRequestStatus ?? 'None';

  if (status === 'Requested') {
    return <span className="pp-muted-xs">Waiting for your manager</span>;
  }

  const canEditNow = status === 'Approved' || status === 'New';

  return (
    <>
      <Button size="sm" variant="secondary" onClick={handleOpenChange}>
        {canEditNow ? 'Edit goal' : 'Request edit'}
      </Button>
      <Modal
        open={open}
        onClose={handleCloseChange}
        title={canEditNow ? 'Edit goal' : 'Request a change'}
        description={
          canEditNow
            ? status === 'New'
              ? 'Your manager has not approved this goal yet, so you can still change it.'
              : 'Your manager approved the change. Update the goal and save.'
            : 'Tell your manager what you want to change and why. You can edit the goal after they approve.'
        }
      >
        {canEditNow ? (
          <Flex direction="col" gap="4">
            <GoalFieldsForm values={values} handleChangeValues={setValues} />
            <Flex direction="row" justify="end" gap="2">
              <Button variant="secondary" onClick={handleCloseChange}>
                Cancel
              </Button>
              <Button disabled={!isComplete(values) || isBusy} onClick={handleSaveChange}>
                Save goal
              </Button>
            </Flex>
          </Flex>
        ) : (
          <Flex direction="col" gap="4">
            <Textarea
              value={reason}
              onChange={handleChangeReason}
              rows={3}
              placeholder="What do you want to change, and why?"
              aria-label="Reason for the change"
            />
            <Flex direction="row" justify="end" gap="2">
              <Button variant="secondary" onClick={handleCloseChange}>
                Cancel
              </Button>
              <Button disabled={!reason.trim() || isBusy} onClick={handleSendRequest}>
                Send request
              </Button>
            </Flex>
          </Flex>
        )}
      </Modal>
    </>
  );
}
