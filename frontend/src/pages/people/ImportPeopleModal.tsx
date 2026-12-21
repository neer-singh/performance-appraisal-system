import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { PEOPLE_CSV_HEADERS, PEOPLE_CSV_TEMPLATE, readPeopleCsv, type ParsedPeople } from '@/lib/peopleCsv';
import { Button } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import { Flex, Input, Modal } from '@/components/ui';

const readFileText = (file: File): Promise<string> =>
  typeof file.text === 'function'
    ? file.text()
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });

type Outcome = { created: number; errors: { row: number; message: string }[] };

/** Adds many people from a CSV sheet (save the Excel sheet as CSV). Rows with problems are skipped and listed. */
export function ImportPeopleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [parsed, setParsed] = useState<ParsedPeople | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const importMutation = useMutation({
    mutationFn: (rows: ParsedPeople['rows']) => api.importPeople(rows),
    onSuccess: async (result) => {
      setOutcome(result);
      setFailure(null);
      await queryClient.invalidateQueries();
    },
    onError: (err) => setFailure(getErrorMessage(err, 'The import did not finish.')),
  });

  const handleChooseFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setOutcome(null);
    setFailure(null);
    if (!file) {
      setParsed(null);
      return;
    }
    setParsed(readPeopleCsv(await readFileText(file)));
  };

  const handleDownloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([PEOPLE_CSV_TEMPLATE], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'people-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleStartImport = () => {
    if (parsed && parsed.rows.length > 0) importMutation.mutate(parsed.rows);
  };

  const handleCloseImport = () => {
    setParsed(null);
    setOutcome(null);
    setFailure(null);
    onClose();
  };

  const canImport = Boolean(parsed && parsed.rows.length > 0 && parsed.problems.length === 0 && !outcome);

  return (
    <Modal
      open={open}
      onClose={handleCloseImport}
      title="Import people from a sheet"
      description="Save your Excel sheet as a CSV (comma-separated values) file and choose it here. List each manager above their team."
      maxWidthClass="max-w-2xl"
    >
      <Flex direction="col" gap="4">
        <p className="pp-muted-xs">Columns: {PEOPLE_CSV_HEADERS.join(', ')}.</p>
        <Flex direction="row" gap="2" align="center" wrap="wrap">
          <Button type="button" variant="secondary" size="sm" onClick={handleDownloadTemplate}>
            Download template
          </Button>
          <Input
            type="file"
            accept=".csv,text/csv"
            onChange={handleChooseFile}
            aria-label="People CSV file"
          />
        </Flex>
        {parsed && parsed.problems.length > 0 && (
          <Toast tone="error">{parsed.problems.slice(0, 5).join(' ')}</Toast>
        )}
        {parsed && parsed.problems.length === 0 && !outcome && (
          <p className="pp-muted-xs">{parsed.rows.length} people found in the file.</p>
        )}
        {failure && <Toast tone="error">{failure}</Toast>}
        {outcome && (
          <Flex direction="col" gap="2">
            <Toast tone="success">{outcome.created} people added.</Toast>
            {outcome.errors.length > 0 && (
              <Flex direction="col" gap="1" className="pp-import-errors">
                <span className="pp-strong">{outcome.errors.length} rows were skipped:</span>
                {outcome.errors.slice(0, 20).map((e) => (
                  <span key={e.row} className="pp-muted-xs">
                    Row {e.row}: {e.message}
                  </span>
                ))}
              </Flex>
            )}
          </Flex>
        )}
        <Flex direction="row" justify="end" gap="2">
          <Button type="button" variant="secondary" onClick={handleCloseImport}>
            {outcome ? 'Done' : 'Cancel'}
          </Button>
          {!outcome && (
            <Button
              type="button"
              onClick={handleStartImport}
              disabled={!canImport || importMutation.isPending}
            >
              {importMutation.isPending ? 'Importing...' : 'Import'}
            </Button>
          )}
        </Flex>
      </Flex>
    </Modal>
  );
}
