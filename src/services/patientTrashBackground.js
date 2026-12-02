import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { patientTrash } from './patientDatabase';

const name = 'purge-expired-patient-trash';
const supported = Platform.OS === 'ios' && !isRunningInExpoGo();

if (supported) {
  TaskManager.defineTask(name, async () => {
    try {
      await patientTrash.purgeExpiredOnDevice();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      // The foreground cleanup also retries if the database key was unavailable.
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function registerPatientTrashCleanup() {
  if (!supported || !await TaskManager.isAvailableAsync()) return;
  if (await BackgroundTask.getStatusAsync() !== BackgroundTask.BackgroundTaskStatus.Available) return;
  if (!await TaskManager.isTaskRegisteredAsync(name)) {
    await BackgroundTask.registerTaskAsync(name, { minimumInterval: 60 });
  }
}
