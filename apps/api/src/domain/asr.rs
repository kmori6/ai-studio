#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AsrProfile {
    right_context: u8,
    endpointing: bool,
}

impl AsrProfile {
    pub fn new(right_context: u8, endpointing: bool) -> Option<Self> {
        matches!(right_context, 0 | 1 | 3 | 6 | 13).then_some(Self {
            right_context,
            endpointing,
        })
    }

    pub fn right_context(self) -> u8 {
        self.right_context
    }

    pub fn endpointing(self) -> bool {
        self.endpointing
    }
}

impl Default for AsrProfile {
    fn default() -> Self {
        Self {
            right_context: 3,
            endpointing: false,
        }
    }
}
