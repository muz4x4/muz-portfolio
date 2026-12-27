import { ScreenHeader, SectionTitle } from '../../ui';
import { goBack } from '../router';
import { KeyForm } from './KeyForm';

export function KeysScreen() {
  return (
    <>
      <ScreenHeader title="Price keys" subtitle="Kept on this device only, and never in a backup" onBack={goBack} />
      <SectionTitle title="Finnhub" />
      <KeyForm name="finnhub" />
      <SectionTitle title="Twelve Data" />
      <KeyForm name="twelveData" />
    </>
  );
}
