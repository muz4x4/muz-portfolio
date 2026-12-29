import { Illustrated } from './HelpPicture';
import type { HelpSection } from './types';

export const assets: HelpSection = {
  title: 'Your other assets',
  topics: [
    ['Adding an asset', 'An asset is anything you value yourself, such as a home or a car. On Home, tap Add an asset. Give it any name, what it’s worth and the date of that value. If you owe money on it, enter what’s left after the loan, because the app doesn’t track debts.'],
    ['Portfolio and Total assets', 'Portfolio is your shares and cash. Total assets adds everything here. Today’s change and your profit are about your shares only.'],
    ['A new value', (
      <Illustrated name="asset" label="A made-up car, with its value, graph and valuations">
        <p>Tap the asset, then Add valuation. Type the new value and its date, and a comment if you like, such as who valued it. You can add older ones too.</p>
        <p>They’re listed newest first, each with its change from the one before. Tap one to correct or delete it. If a value is far from the ones beside it, the app asks you to check it first.</p>
      </Illustrated>
    )],
    ['The graphs', 'A value stays the same until the date of the next one, so the line goes in steps. An asset counts from the date of its first valuation. In the Assets and Total graphs, a line marks when one was added, and that never counts as a gain.'],
    ['Rename, reorder or delete', 'Tap Edit beside Assets on Home. Drag an asset by its handle to move it. To rename or delete one, tap its arrow in that list. You can undo either.'],
  ],
};
