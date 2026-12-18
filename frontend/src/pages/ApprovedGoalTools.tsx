import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Form';
import { Modal, Flex, Select } from '@/components/ui';
import { GOAL_CATEGORIES } from '@/lib/goalOptions';
import type { KraDto } from '@/types/api';

export type GoalFields = { title: string; category: string; description: string };

const EMPTY_GOAL: GoalFields = { title: '', category: '', description: '' };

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

  return (
    <Flex direction="col" gap="2">
      <Input
        value={values.title}
        onChange={handleChangeGoalTitle}
        placeholder="Goal title"
        aria-label="New goal title"
      />
      <Select
        options={[...GOAL_CATEGORIES]}
        value={values.category}
        onValueChange={handleChangeGoalCategory}
        placeholder="Choose category"
        aria-label="New goal category"
      />
      <Textarea
        value={values.description}
        onChange={handleChangeGoalDescription}
        rows={2}
        placeholder="Describe the goal and why it matters..."
        aria-label="New goal description"
      />
    </Flex>
  );
}

const isComplete = (v: GoalFields) => Boolean(v.title.trim() && v.category && v.description.trim());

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
    <Card direction="col" className="p-5" data-testid="add-goal-card">
      <h2 className="pp-heading-sm">Add a new goal</h2>
      <p className="pp-muted-xs">You can add a goal at any time. It starts as Not started.</p>
      <GoalFieldsForm values={values} handleChangeValues={setValues} />
      <Flex justify="end">
        <Button disabled={!isComplete(values) || isAdding} onClick={handleSubmitNewGoal}>
          <Plus className="pp-icon-sm" /> {isAdding ? 'Adding...' : 'Add goal'}
        </Button>
      </Flex>
    </Card>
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

  return (
    <>
      <Button size="sm" variant="secondary" onClick={handleOpenChange}>
        {status === 'Approved' ? 'Edit goal' : 'Request change'}
      </Button>
      <Modal
        open={open}
        onClose={handleCloseChange}
        title={status === 'Approved' ? 'Edit goal' : 'Request a change'}
        description={
          status === 'Approved'
            ? 'Your manager approved the change. Update the goal and save.'
            : 'Tell your manager what you want to change and why. You can edit the goal after they approve.'
        }
      >
        {status === 'Approved' ? (
          <Flex direction="col" gap="3">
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
          <Flex direction="col" gap="3">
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
