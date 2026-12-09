import { useState } from 'react';

/** Submit state shared by the moderation forms. The caller closes the form on success. */
export function useSubmit(action) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (request) => {
    setSubmitting(true);
    setError('');
    try {
      await action(request);
    } catch (err) {
      setError(err?.message || 'The request failed.');
      setSubmitting(false);
    }
  };

  return { submitting, error, submit };
}
