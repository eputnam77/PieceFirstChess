/** The learner's saved turns, in step with the database. */

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { deleteAllTurns, recentTurns, saveTurn } from "@pf/training-db";

/**
 * @returns {{rows: object[], load: Function, add: Function, clear: Function}}
 *   the turns, oldest first, and ways to change them
 */
const useTraining = () => {
  const [rows, setRows] = useState([]);

  const load = useCallback(async () => {
    try {
      setRows(await recentTurns());
    } catch (error) {
      // The coach works without its memory.
      console.error("Couldn't read the saved turns:", error);
    }
  }, []);

  const add = useCallback((row) => {
    setRows((current) => [...current.filter(({ id }) => id !== row.id), row]);
    saveTurn(row).catch((error) => {
      console.error("Couldn't save a turn:", error);
    });
  }, []);

  const clear = useCallback(async () => {
    try {
      await deleteAllTurns();
      setRows([]);
      toast.success("Training history deleted.");
    } catch (error) {
      console.error("Couldn't delete the training history:", error);
      toast.error("Couldn't delete the training history.");
    }
  }, []);

  return useMemo(() => ({ rows, load, add, clear }), [rows, load, add, clear]);
};

export default useTraining;
